import Column from "@/components/Grid/Column";
import { toggleShowShopList } from "@/events/mota";
import { openShop } from "@/events/common";
import { mediumWhiteBorder, thinWhiteBorder } from "@/constant/border";
import { font25 } from "@/constant/font";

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

  onClick({ props }) {
    // 用 shopId 打开对应商店，不再依赖显示文本（显示文本已改成中文名）。
    const { shopId } = props;
    this.$event.emit(toggleShowShopList);
    this.$event.emit(openShop, shopId);
  },

  render() {
    this.ensureShopData();
    return (
      <view
        position={{
          x: this.$config.screen.width / 2,
          y: this.$config.screen.height / 2,
        }}
        size={{ width: 9, height: 8 }}
        align="center"
        verticalAlign="middle"
        bgColor="black"
        border={mediumWhiteBorder}
      >
        <view
          text="选择商店"
          position={{ x: 4.5, y: 0.8 }}
          style={{ font: font25 }}
        ></view>
        <Column
          position={{ x: 1, y: 1.5 }}
          render={this.$state.save.shops.map((shopId) => {
            return (
              <view
                text={this.shopName(shopId)}
                shopId={shopId}
                size={{ height: 0.7, width: 7 }}
                style={{ textAlign: "center", textBaseline: "middle" }}
                bgColor={"rgba(0,0,0,.5)"}
                border={thinWhiteBorder}
                onClick={this.onClick}
              ></view>
            );
          })}
        ></Column>
      </view>
    );
  },
};
