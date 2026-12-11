import Column from "@/components/Layout/Column";
import { toggleShowShopList } from "@/events/panel";
import { openShop } from "@/events/common";
import { PANEL, PANEL_BORDER, BUTTON_BORDER, TITLE_FONT, SECTION_FONT, BUTTON_FONT } from "@/ui/modal/theme";
import { isOutsidePanel } from "@/utils/modals";
import { isFreeAccess, isOpenAllShops } from "@/utils/unlock";

const WIDTH = 11;
// 列表区从 y=1.85 起，Column 每行占 1 格（条高 0.72），面板高度按条数算。
const LIST_Y = 1.85;
const ROW_STEP = 1;
const ITEM_H = 0.72;

export default {
  onCreate() {
    // render 每帧都可能触发 ensureShopData，用它记录正在加载的商店避免重复请求。
    this.pendingShopIds = new Set();
  },

  // 可见商店：全部商店 / 全图开放列出 config 里的全部店铺，否则只列进过的。
  visibleShops() {
    if (isOpenAllShops(this.$state) || isFreeAccess(this.$state)) {
      return (this.$config.save && this.$config.save.allShops) || [];
    }
    const shops = this.$state.save.shops || [];
    return Array.isArray(shops) ? shops : [];
  },

  // 商店 JSON 是 openShop 时按需单个加载的，首次打开列表可能一个都没加载。
  // 这里补齐可见商店数据；引擎每帧重渲染，数据到位后自动从 id 切换成中文名。
  ensureShopData() {
    const shops = this.$loader.getResource("shops");
    this.visibleShops().forEach((shopId) => {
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

  // 面板内部点击不冒泡到遮罩
  onPanelClick(e) {
    if (e) {
      e.cancelBubble = true;
    }
    // 命中框可能落在面板外（见 isOutsidePanel 注释），按真实矩形兜底关闭
    if (isOutsidePanel(e, this.$config.screen, this.panelSize)) {
      this.$event.emit("toggleShowShopList");
    }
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
    const shops = this.visibleShops();
    // 高度跟着商店条数走：没有底部关闭提示了，不留空白。
    const rows = Math.max(1, shops.length);
    const height = LIST_Y + (rows - 1) * ROW_STEP + ITEM_H + 0.5;
    this.panelSize = { width: WIDTH, height };
    return (
      <view
        position={{
          x: this.$config.screen.width / 2,
          y: this.$config.screen.height / 2,
        }}
        size={{ width: WIDTH, height }}
        align="center"
        verticalAlign="middle"
        bgColor={PANEL.panel}
        border={PANEL_BORDER}
        onClick={this.onPanelClick}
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
        {this.renderSection(1.12, (isOpenAllShops(this.$state) || isFreeAccess(this.$state)) ? "全部商店" : "可进入的商店")}

        <Column
          position={{ x: 1.5, y: LIST_Y }}
          render={shops.map((shopId, index) => (
            <view
              text={this.shopName(shopId)}
              shopId={shopId}
              size={{ height: ITEM_H, width: 8 }}
              style={{ textAlign: "center", textBaseline: "middle", font: BUTTON_FONT, fillStyle: PANEL.gold }}
              bgColor={index % 2 ? PANEL.stripe : undefined}
              border={BUTTON_BORDER}
              onClick={this.onClick}
            />
          ))}
        ></Column>
      </view>
    );
  },
};
