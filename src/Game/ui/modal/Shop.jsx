import Select from "@/components/Base/Select";
import {
  PANEL,
  PANEL_BORDER,
  BUTTON_BORDER,
  TITLE_FONT,
  SECTION_FONT,
  BUTTON_FONT,
} from "@/ui/modal/theme";
import { isOutsidePanel } from "@/utils/modals";

const width = 11;
const height = 8.2;
// 选项框宽度：需容纳最长选项文字（如「购买1把黄钥匙」）+ 右侧价签。
const optionWidth = 7;

// 选项文字里原本把价格写在括号里（「提升一级(100)」），金币商店则只写在台词里。
// 统一改成「文字 + 右侧价签」，价签由 need/effect 算出来，买不买得起一眼可见。
const TRAILING_PRICE = /\(\s*\d+\s*\)\s*$/;
const KEY_NAMES = { yellowKey: "黄钥匙", blueKey: "蓝钥匙", redKey: "红钥匙" };

const stripPrice = (text) => (text || "").replace(TRAILING_PRICE, "").trim();

// 价签规则：卖出类（effect 里进金币）标 +N 金；其余按 need 里扣的金币/经验/钥匙标负数。
const priceOf = (option) => {
  const need = String(option.need || "");
  const gain = String(option.effect || "").match(/money:(\d+)/);
  if (gain) {
    return { text: `+${Number(gain[1])} 金`, kind: "gain" };
  }
  const spend = need.match(/^(money|hero\.exp|items\.([A-Za-z0-9_]+)):-(\d+)$/);
  if (spend) {
    const amount = Number(spend[3]);
    if (spend[1] === "money") {
      return { text: `-${amount} 金`, kind: "cost" };
    }
    if (spend[1] === "hero.exp") {
      return { text: `-${amount} 经验`, kind: "cost" };
    }
    return { text: `-${amount} ${KEY_NAMES[spend[2]] || "钥匙"}`, kind: "cost" };
  }
  return null;
};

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

  // 面板内部点击不冒泡到遮罩：按钮自有 onClick，其余空白处不该顺手关窗
  onPanelClick(e) {
    if (e) {
      e.cancelBubble = true;
    }
    // 命中框可能落在面板外（见 isOutsidePanel 注释），按真实矩形兜底关闭
    if (isOutsidePanel(e, this.$config.screen, { width, height })) {
      this.$event.emit("closeShop");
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
    return lines;
  },

  // 供 Select 渲染的选项：去掉文字里的括号价格，补上价签与「买不起」状态。
  // 条件判断复用 checkSaveByStr，保证置灰逻辑和点击时的拦截完全一致。
  shopOptions() {
    return (this.shopJSON.choices || []).map((option) => {
      const price = priceOf(option);
      let disabled = false;
      if (option.need) {
        const ok = this.$event.emit("checkSaveByStr", option.need);
        // 没有注册校验事件时（异常情况）不置灰，避免整排都灰掉没法买
        disabled = ok === false;
      }
      return { ...option, text: stripPrice(option.text), price, disabled };
    });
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
        onClick={this.onPanelClick}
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
          registerRef
          position={{ x: (width - optionWidth) / 2, y: 4.9 }}
          optionSize={{ width: optionWidth, height: 0.85, font: BUTTON_FONT, border: BUTTON_BORDER, gap: 0.15 }}
          options={this.shopOptions()}
          onConfirm={this.onConfirm}
        />
      </view>
    );
  },
};
