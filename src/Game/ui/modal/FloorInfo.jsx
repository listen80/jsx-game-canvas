import { toggleShowFloorInfo, toggleShowEnemyInfo } from "@/events/mota";
import {
  PANEL,
  PANEL_BORDER,
  BUTTON_BORDER,
  TITLE_FONT,
  SECTION_FONT,
  BUTTON_FONT,
} from "./theme";

const WIDTH = 13;
const HEIGHT = 11.2;

// 统计地图里出现过的某一类图元种类数（按 mapping.dat 的 name 去重）。
// 纯数据函数，不能用 this，也不要在里面写 JSX。
function countTypes(map, mapping, type) {
  const names = Object.create(null);
  const collect = (value) => {
    const info = mapping && mapping[value];
    if (info && info.type === type) {
      names[info.name] = true;
    }
  };
  if (map) {
    (map.mapTerrains || []).forEach((row) => row.forEach(collect));
    (map.mapEvents || []).forEach((item) => collect(item.value));
  }
  return Object.keys(names).length;
}

// 从地图事件里找出楼梯通往的下一层（忽略返回低层的楼梯）
function findExit(map, mapId, maps) {
  const ids = [];
  (map && map.mapEvents || []).forEach((item) => {
    (item.events || []).forEach((event) => {
      if (event.type === "loadMap" && event.data && event.data.mapId) {
        const target = event.data.mapId;
        if (target !== mapId && target !== "MT0" && ids.indexOf(target) < 0) {
          ids.push(target);
        }
      }
    });
  });
  if (!ids.length) {
    return null;
  }
  const next = ids[0];
  const name = maps[next] && maps[next].name;
  return name ? `${name}（${next}）` : next;
}

export default {
  onCreate() {
    this.pendingShopIds = new Set();
  },

  // 商店 JSON 是按需加载的，直接读 getResource("shops") 可能是空的，
  // 本层商店名会一直显示「无」。这里补齐所有已登记商店，数据到位后自动重绘。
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

  onClose(e) {
    e.cancelBubble = true;
    this.$event.emit(toggleShowFloorInfo);
  },

  // 直接跳到本层怪物图鉴
  onEnemyInfo(e) {
    e.cancelBubble = true;
    this.$state.showFloorInfo = false;
    this.$event.emit(toggleShowEnemyInfo);
  },

  renderSection(y, title) {
    return (
      <view position={{ x: 0.5, y }} size={{ width: WIDTH - 1, height: 0.55 }} bgColor={PANEL.header}>
        <view
          text={title}
          position={{ x: 0.25, y: 0 }}
          size={{ width: WIDTH - 1.5, height: 0.55 }}
          style={{ font: SECTION_FONT, textAlign: "left", fillStyle: PANEL.gold }}
        />
      </view>
    );
  },

  renderStat(y, label, value) {
    return (
      <view position={{ x: 0.5, y }} size={{ width: WIDTH - 1, height: 0.58 }}>
        <view
          text={label}
          position={{ x: 0.25, y: 0 }}
          size={{ width: 5, height: 0.58 }}
          style={{ font: SECTION_FONT, textAlign: "left", fillStyle: PANEL.text }}
        />
        <view
          text={String(value)}
          // textAlign:right 以 position.x 为文字右边缘
          position={{ x: WIDTH - 1, y: 0 }}
          size={{ width: 6, height: 0.58 }}
          style={{ font: BUTTON_FONT, textAlign: "right", fillStyle: PANEL.gold }}
        />
      </view>
    );
  },

  renderHint(y, text) {
    return (
      <view
        text={text}
        position={{ x: 0.75, y }}
        size={{ width: WIDTH - 1.5, height: 0.55 }}
        style={{ font: SECTION_FONT, textAlign: "left", fillStyle: PANEL.text }}
      />
    );
  },

  render() {
    this.ensureShopData();
    const { mapId, save } = this.$state;
    const maps = this.$loader.getResource("maps");
    const map = maps[mapId] || {};
    const mapping = this.$loader.getResource("mapping");
    const shops = this.$loader.getResource("shops") || {};
    const pos = (save && save.position) || { x: 0, y: 0 };

    const monsters = countTypes(map, mapping, "enemys");
    const items = countTypes(map, mapping, "items");
    const exit = findExit(map, mapId, maps);
    const floorNo = Number((String(map.name || "").match(/\d+/) || [])[0] || 0);
    const localShops = (save.shops || [])
      .map((id) => shops[id] && shops[id].title)
      .filter((title) => title && title.indexOf(floorNo + "楼") === 0);

    const hint1 = monsters
      ? `本层怪物 ${monsters} 种，点右侧「怪物」可查看战斗损耗。`
      : "本层没有怪物，可以安心探索。";
    const hint2 = exit ? `楼梯通往 ${exit}，出发前备好钥匙与补给。` : "这里是高塔尽头，冒险即将圆满。";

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
        <view position={{ x: 0, y: 0 }} size={{ width: WIDTH, height: 1 }} bgColor={PANEL.header}>
          <view
            text={map.name || mapId}
            position={{ x: 0, y: 0 }}
            size={{ width: WIDTH, height: 1 }}
            style={{ font: TITLE_FONT, fillStyle: PANEL.gold }}
          />
        </view>
        <view position={{ x: 0, y: 1 }} size={{ width: WIDTH, height: 0.04 }} bgColor={PANEL.divider} />

        {this.renderSection(1.15, "本层情报")}
        {this.renderStat(1.9, "地图编号", mapId || "-")}
        {this.renderStat(2.52, "当前坐标", `(${pos.x || 0}, ${pos.y || 0})`)}
        {this.renderStat(3.14, "地图尺寸", `${map.width || "-"} × ${map.height || "-"}`)}
        {this.renderStat(3.76, "楼梯通往", exit || "无")}

        {this.renderSection(4.5, "资源分布")}
        {this.renderStat(5.25, "怪物种类", `${monsters} 种`)}
        {this.renderStat(5.87, "道具种类", `${items} 种`)}
        {this.renderStat(6.49, "本层商店", localShops.length ? localShops.join("、") : "无")}

        {this.renderSection(7.25, "冒险提示")}
        {this.renderHint(7.95, hint1)}
        {this.renderHint(8.55, hint2)}

        <view position={{ x: 0.5, y: 9.45 }} size={{ width: WIDTH - 1, height: 0.04 }} bgColor={PANEL.line} />
        <view
          text="查看怪物"
          position={{ x: 1.2, y: 9.8 }}
          size={{ width: 4, height: 0.9 }}
          bgColor={PANEL.header}
          border={BUTTON_BORDER}
          style={{ font: BUTTON_FONT, fillStyle: PANEL.text }}
          onClick={this.onEnemyInfo}
        />
        <view
          text="返 回"
          position={{ x: 7.8, y: 9.8 }}
          size={{ width: 4, height: 0.9 }}
          bgColor={PANEL.goldBg}
          border={BUTTON_BORDER}
          style={{ font: BUTTON_FONT, fillStyle: PANEL.gold }}
          onClick={this.onClose}
        />
      </view>
    );
  },
};
