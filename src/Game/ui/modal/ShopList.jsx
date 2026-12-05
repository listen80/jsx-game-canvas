import Column from "@/components/Grid/Column";
import { toggleShowShopList } from "@/events/mota";
import { openShop } from "@/events/common";
import { PANEL, PANEL_BORDER, BUTTON_BORDER, TITLE_FONT, SECTION_FONT, BUTTON_FONT } from "./theme";

const WIDTH = 11;
const HEIGHT = 9.3;

export default {
  onCreate() {
    // render 每帧都可能触发 ensureShopData，用它记录正在加载的商店避免重复请求。
    this.pendingShopIds = new Set();
  },

  // 商店 JSON 是 openShop 时按需单个加载的，首次打开列表可能一个都没加载。
  // 这里补齐所有商店数据；引擎每帧重渲染，数据到位后自动从 id 切换成中文名。
  ensureShopData() {
    const shops = this.$loader.getResource("shops");
    (this.$state.save.shops || []).forEach((shopId) => {
      if (shops[shopId] || this.pendingShopIds.has(shopId)) {
        return;
      }
      this.pendingShopIds.add(shopId);
      this.$loader.loadShop(shopId).then(() => {
        this.pendingShopIds.delete(shopId);
      });
    });
  },

  shopName(shopId) {
    const shops = this.$loader.getResource("shops");
    return (shops[shopId] && shops[shopId].title) || shopId;
  },

  onClick(e) {
    // 阻断冒泡，否则会继续命中 Modal 遮罩的 onClose，把刚打开的商店列表又切回来
    e.cancelBubble = true;
    // 用 shopId 打开对应商店，不再依赖显示文本（显示文本已改成中文名）。
    const { shopId } = e.props;
    this.$event.emit(toggleShowShopList);
    this.$event.emit(openShop, shopId);
  },

  onClose(e) {
    e.cancelBubble = true;
    this.$event.emit(toggleShowShopList);
  },

  renderSection(y, title) {
    return (
      <view position={{ x: 0.5, y }} size={{ width: WIDTH - 1, height: 0.5 }} bgColor={PANEL.header}>
        <view
          text={title}
          position={{ x: 0.25, y: 0 }}
          size={{ width: WIDTH - 1.5, height: 0.5 }}
          style={{ font: SECTION_FONT, textAlign: "left", fillStyle: PANEL.gold }}
        />
      </view>
    );
  },

  render() {
    this.ensureShopData();
    return (
      <view
        position={{
          x: this.$config.screen.width / 2,
          y: this.$config.screen.height / 2,
        }}
        size={{ width: WIDTH, height: HEIGHT }}
        align="center"
        verticalAlign="middle"
        bgColor={PANEL.panel}
        border={PANEL_BORDER}
      >
        <view position={{ x: 0, y: 0 }} size={{ width: WIDTH, height: 0.95 }} bgColor={PANEL.header}>
          <view
            text="选择商店"
            position={{ x: 0, y: 0 }}
            size={{ width: WIDTH, height: 0.95 }}
            style={{ font: TITLE_FONT, fillStyle: PANEL.gold }}
          />
        </view>
        <view position={{ x: 0, y: 0.95 }} size={{ width: WIDTH, height: 0.04 }} bgColor={PANEL.divider} />
        {this.renderSection(1.12, "可进入的商店")}

        <Column
          position={{ x: 1.5, y: 1.85 }}
          render={(this.$state.save.shops || []).map((shopId, index) => (
            <view
              text={this.shopName(shopId)}
              shopId={shopId}
              size={{ height: 0.72, width: 8 }}
              style={{ textAlign: "center", textBaseline: "middle", font: BUTTON_FONT, fillStyle: PANEL.gold }}
              bgColor={index % 2 ? PANEL.stripe : undefined}
              border={BUTTON_BORDER}
              onClick={this.onClick}
            />
          ))}
        ></Column>

        <view
          text="返 回"
          position={{ x: (WIDTH - 4) / 2, y: HEIGHT - 1.1 }}
          size={{ width: 4, height: 0.8 }}
          bgColor={PANEL.header}
          border={BUTTON_BORDER}
          style={{ font: BUTTON_FONT, fillStyle: PANEL.text }}
          onClick={this.onClose}
        />
      </view>
    );
  },
};
