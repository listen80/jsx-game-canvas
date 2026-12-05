import Select from "@/components/Base/Select";
import {
  PANEL,
  PANEL_BORDER,
  BUTTON_BORDER,
  TITLE_FONT,
  SECTION_FONT,
  BUTTON_FONT,
  SMALL_FONT,
} from "./theme";

const width = 11;
const height = 9.2;
// 选项框宽度：需容纳最长选项文字（如「购买1把黄钥匙(10)」）。
const optionWidth = 7;

// 六个商店（3楼/11楼商店、5楼/13楼老人、钥匙买卖）共用这一个组件：
// 只按 $state.shopId 读取对应 JSON，不按 shopId 复制弹窗。
export default {
  onCreate() {
    this.pendingShopLoads = new Set();
    this.ensureShop();
  },

  onUpdate(props, prevProps) {
    if (props.shopId !== prevProps.shopId) {
      this.ensureShop();
    }
  },

  ensureShop() {
    // 优先用 props（由 onUpdate 驱动），兼容旧调用直接读 $state.shopId
    const shopId = this.props.shopId || this.$state.shopId;
    if (!shopId) {
      return;
    }
    if (this.shopId === shopId && this.shopJSON) {
      return;
    }
    this.shopId = shopId;
    this.shopJSON = this.$loader.getResource("shops")[shopId];
    if (!this.shopJSON) {
      // 正常入口 openShop 会先 loadShop；这里兜底按需加载，
      // 让同一个组件也能直接切换 shopId 而不显示空白。
      if (!this.pendingShopLoads.has(shopId)) {
        this.pendingShopLoads.add(shopId);
        this.$loader
          .loadShop(shopId)
          .then(() => {
            this.pendingShopLoads.delete(shopId);
            if (this.shopId === shopId) {
              this.ensureShop();
            }
          })
          .catch(() => this.pendingShopLoads.delete(shopId));
      }
      return;
    }
    // 运行中 shops 可能被外部/旧档改坏成 null，容错后再用，避免每帧抛错白屏。
    if (!Array.isArray(this.$state.save.shops)) {
      this.$state.save.shops = [];
    }
    if (!this.$state.save.shops.includes(shopId)) {
      this.$state.save.shops.push(shopId);
    }
    this.textArr = this.shopJSON.text.split(/\n/);
  },

  // 兑换音效：资源缺失或自动播放被拦截都不影响交易本身
  playSe(name) {
    try {
      this.$sound && this.$sound.play("se", name);
    } catch (e) {
      // 音效缺失不影响购买
    }
  },

  onConfirm(option, index) {
    const { need, effect } = option;
    if (need) {
      if (this.$event.emit("checkSaveByStr", need)) {
        this.$event.emit("setSaveByStr", need);
        this.$event.emit("setSaveByStr", effect);
        // 购买后保持弹窗打开，方便用户连续兑换；数值变化同步显示在左侧状态栏。
        this.$event.emit("message", "兑换成功！");
        this.playSe("buy.mp3");
      } else {
        this.$event.emit("message", "条件不足，无法兑换");
        this.playSe("sell.mp3");
      }
      return;
    }
    // 没有消耗条件的选项只可能是旧数据里的「离开」，走统一关闭入口。
    this.$event.emit("closeShop");
  },

  // 退出按钮：走 closeShop handler 统一清理 shopId，不直接改 $state
  onExit(e) {
    if (e) {
      e.cancelBubble = true;
    }
    this.$event.emit("closeShop");
  },

  renderSection(y, title) {
    return (
      <view position={{ x: 0.5, y }} size={{ width: width - 1, height: 0.5 }} bgColor={PANEL.header}>
        <view
          text={title}
          position={{ x: 0.25, y: 0 }}
          size={{ width: width - 1.5, height: 0.5 }}
          style={{ font: SECTION_FONT, textAlign: "left", fillStyle: PANEL.gold }}
        />
      </view>
    );
  },

  renderText() {
    const lines = this.textArr.map((text, index) => (
      <view
        position={{ y: index * 0.55 }}
        size={{ width: width - 2, height: 0.55 }}
        text={text}
        style={{ font: BUTTON_FONT, textAlign: "left", fillStyle: PANEL.text }}
      />
    ));
    lines.push(
      <view
        position={{ y: this.textArr.length * 0.55 + 0.25 }}
        size={{ width: width - 2, height: 0.5 }}
        text="可连续兑换，点退出离开"
        style={{ font: SMALL_FONT, textAlign: "left", fillStyle: PANEL.muted }}
      />
    );
    return lines;
  },

  render() {
    // shopId 变化由 onUpdate 统一处理，render 不再做副作用轮询
    if (!this.shopJSON) {
      return null;
    }
    return (
      <view
        position={{
          x: this.$config.screen.width / 2,
          y: this.$config.screen.height / 2,
        }}
        size={{ width, height }}
        align="center"
        verticalAlign="middle"
        bgColor={PANEL.panel}
        border={PANEL_BORDER}
      >
        <view position={{ x: 0, y: 0 }} size={{ width, height: 0.95 }} bgColor={PANEL.header}>
          <view
            text={this.shopJSON.title}
            position={{ x: 0, y: 0 }}
            size={{ width, height: 0.95 }}
            style={{ font: TITLE_FONT, fillStyle: PANEL.gold }}
          />
        </view>
        <view position={{ x: 0, y: 0.95 }} size={{ width, height: 0.04 }} bgColor={PANEL.divider} />

        {this.renderSection(1.12, "老板的话")}
        <view position={{ x: 1, y: 1.8 }}>{this.renderText()}</view>

        {this.renderSection(4.25, "可 兑 换")}
        <Select
          position={{ x: (width - optionWidth) / 2, y: 4.9 }}
          optionSize={{ width: optionWidth, height: 0.85, font: BUTTON_FONT, border: BUTTON_BORDER, gap: 0.15 }}
          options={this.shopJSON.choices}
          onConfirm={this.onConfirm}
        />

        <view
          text="返 回"
          position={{ x: (width - 4) / 2, y: 8 }}
          size={{ width: 4, height: 0.8 }}
          bgColor={PANEL.header}
          border={BUTTON_BORDER}
          style={{ font: BUTTON_FONT, fillStyle: PANEL.text }}
          onClick={this.onExit}
        />
      </view>
    );
  },
};
