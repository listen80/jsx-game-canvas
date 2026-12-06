import { toggleShowFloorInfo, toggleShowEnemyInfo } from "@/events/mota";
import { getFloorName } from "@/utils/floorName";
import { getBlockKey } from "@/utils/block";
import { forEachMapBlock } from "@/utils/mapBlocks";
import {
  PANEL,
  PANEL_BORDER,
  BUTTON_BORDER,
  ACTIVE_BORDER,
  TITLE_FONT,
  SECTION_FONT,
  BUTTON_FONT,
  SMALL_FONT,
  HUD_FONT,
  DIALOG_FONT,
} from "./theme";

const WIDTH = 13;
const HEIGHT = 11;

// 剩余图块存活判定：被 removeBlock 摘掉（destroyed）或怪物已击杀（killed）都不算。
// 情报与评分都按「这一层还剩什么」算，否则搜完一层仍显示「怪 8 种」、评分也不掉。
function makeAliveChecker(mapId, save) {
  const destroyed = (save && save.mapsDestroyTerrains) || {};
  const killed = (save && save.killedMonsters) || {};
  return (x, y) => {
    const key = getBlockKey(mapId, x, y);
    return !destroyed[key] && !killed[key];
  };
}

// 统计地图里出现过的某一类图元种类数（按 mapping.dat 的 name 去重）。
// 纯数据函数，不能用 this，也不要在里面写 JSX。
function countTypes(map, mapping, type, $state, alive) {
  const names = Object.create(null);
  const collect = (value, x, y) => {
    const info = mapping && mapping[value];
    if (info && info.type === type && alive(x, y)) {
      names[info.name] = true;
    }
  };
  // 同格候选图块按 when / unless 二选一，只统计当前存在的那套
  forEachMapBlock(map, collect, $state);
  return Object.keys(names).length;
}

// 道具价值表：越稀有越值钱。表里没有的道具走兜底值，新增道具不会崩。
const ITEM_VALUE = {
  wand0: 30,
  wand1: 30,
  wand2: 30,
  sword5: 20,
  shield5: 20,
  sword3: 12,
  shield3: 12,
  sword1: 6,
  shield1: 6,
  redJewel: 8,
  blueJewel: 8,
  redKey: 7,
  blueKey: 5,
  redPotion: 4,
  bluePotion: 6,
  holyWater: 5,
  book: 6,
  moneyPocket: 4,
  yellowKey: 3,
  pickaxe: 3,
  compass: 3,
  cross: 3,
  boxKey: 2,
  bigFly: 2,
};
const DEFAULT_ITEM_VALUE = 1;

// 达到第 i 个阈值就多一颗星，最终 1~5 星
function starOf(value, thresholds) {
  let star = 1;
  thresholds.forEach((threshold) => {
    if (value >= threshold) {
      star += 1;
    }
  });
  return star;
}

// 星级用实心/空心圆点：楷体没有 ★ 的字形，画出来是缺字方框
const starBar = (star) => "●".repeat(star) + "○".repeat(Math.max(0, 5 - star));

// 评级表：分数段 → 字母 + 颜色 + 一句评语（评语即原来的「冒险提示」）
const GRADE_TABLE = [
  { min: 90, grade: "S", color: PANEL.gold, comment: "肥得流油，务必搜干净再走" },
  { min: 75, grade: "A", color: PANEL.on, comment: "值得一探，该拿的都拿掉" },
  { min: 60, grade: "B", color: PANEL.text, comment: "中规中矩，别在本层恋战" },
  { min: 45, grade: "C", color: PANEL.muted, comment: "费力不讨好，量力而行" },
  { min: 0, grade: "D", color: PANEL.danger, comment: "硬骨头，别硬拼，带足补给" },
];

// 本层评分：把「剩余怪物威胁」「剩余道具价值」「剩余阻塞」折成三星，
// 再加权成一个 0~100 的分。
// 危险低 + 收益高 + 门少 → 高分，含义是「这一层清场的性价比」。
function rateFloor(map, mapping, spriteEnemys, $state, alive) {
  let threat = 0;
  let gain = 0;
  let block = 0;
  const collect = (value, x, y) => {
    const info = mapping && mapping[value];
    if (!info || !alive(x, y)) {
      return;
    }
    if (info.type === "enemys") {
      const enemy = spriteEnemys && spriteEnemys[info.name];
      // 单体威胁：血量托底，攻击更能决定打不打得起，防御再抬一点
      if (enemy) {
        threat += enemy.hp * 0.35 + enemy.atk * 2.2 + enemy.def * 1.1;
      }
    } else if (info.type === "items") {
      gain += ITEM_VALUE[info.name] || DEFAULT_ITEM_VALUE;
    } else if (info.type === "terrains") {
      if (info.name === "darkWall") {
        block += 3;
      } else if (info.name === "steelDoor") {
        block += 2;
      } else if (/Door$/.test(info.name)) {
        block += 1;
      }
    }
  };
  forEachMapBlock(map, collect, $state);

  const danger = starOf(threat, [2000, 8000, 25000, 60000]);
  const profit = starOf(gain, [10, 25, 45, 70]);
  // 通路星多 = 阻碍多，和另外两项方向相反，权重也压得最低
  const access = starOf(block, [4, 9, 15, 25]);
  const raw = 50 + (profit - 3) * 10 - (danger - 3) * 10 - (access - 3) * 5;
  const score = Math.max(5, Math.min(99, Math.round(raw)));
  const rating = GRADE_TABLE.find((row) => score >= row.min) || GRADE_TABLE[GRADE_TABLE.length - 1];
  return { score, danger, profit, access, ...rating };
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

  // 评分主行：大号分数 + 评级方框 + 难度星，下接收益/通路与评语
  renderRating(rating) {
    return (
      <view position={{ x: 0.5, y: 1.8 }} size={{ width: WIDTH - 1, height: 1.05 }}>
        <view
          text={String(rating.score)}
          // textAlign:right 时 position.x 就是文字右边缘，size 不参与定位
          position={{ x: 1.7, y: 0 }}
          size={{ width: 1.5, height: 1.15 }}
          style={{
            font: HUD_FONT,
            textAlign: "right",
            textBaseline: "middle",
            fillStyle: PANEL.gold,
          }}
        />
        <view
          text="分"
          position={{ x: 1.82, y: 0.25 }}
          size={{ width: 0.6, height: 0.6 }}
          style={{
            font: SMALL_FONT,
            textAlign: "left",
            textBaseline: "middle",
            fillStyle: PANEL.muted,
          }}
        />
        <view
          position={{ x: 2.55, y: 0.15 }}
          size={{ width: 1.1, height: 0.85 }}
          bgColor={PANEL.goldBg}
          border={ACTIVE_BORDER}
        >
          <view
            text={rating.grade}
            size={{ width: 1.1, height: 0.85 }}
            style={{ font: DIALOG_FONT, textBaseline: "middle", fillStyle: rating.color }}
          />
        </view>
        <view
          text={`难度 ${starBar(rating.danger)}`}
          position={{ x: 4, y: 0.15 }}
          size={{ width: 8, height: 0.85 }}
          style={{
            font: SECTION_FONT,
            textAlign: "left",
            textBaseline: "middle",
            fillStyle: PANEL.text,
          }}
        />
      </view>
    );
  },

  render() {
    this.ensureShopData();
    const { mapId, save } = this.$state;
    const maps = this.$loader.getResource("maps");
    const map = maps[mapId] || {};
    const mapping = this.$loader.getResource("mapping");
    const spriteEnemys = (this.$loader.getResource("sprites") || {}).enemys;
    const shops = this.$loader.getResource("shops") || {};
    const pos = (save && save.position) || { x: 0, y: 0 };
    const alive = makeAliveChecker(mapId, save);

    const monsters = countTypes(map, mapping, "enemys", this.$state, alive);
    const items = countTypes(map, mapping, "items", this.$state, alive);
    const floorNo = Number((String(map.name || "").match(/\d+/) || [])[0] || 0);
    const localShops = (save.shops || [])
      .map((id) => shops[id] && shops[id].title)
      .filter((title) => title && title.indexOf(floorNo + "楼") === 0);
    const rating = rateFloor(map, mapping, spriteEnemys, this.$state, alive);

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
            text={getFloorName(mapId, map)}
            position={{ x: 0, y: 0 }}
            size={{ width: WIDTH, height: 1 }}
            style={{ font: TITLE_FONT, fillStyle: PANEL.gold }}
          />
        </view>
        <view position={{ x: 0, y: 1 }} size={{ width: WIDTH, height: 0.04 }} bgColor={PANEL.divider} />

        {this.renderSection(1.15, "本层评分")}
        <view
          text="按剩余怪物 / 道具 / 门评估"
          position={{ x: WIDTH - 1.2, y: 1.15 }}
          size={{ width: 6, height: 0.55 }}
          style={{ font: SMALL_FONT, textAlign: "right", fillStyle: PANEL.muted }}
        />
        {this.renderRating(rating)}
        <view position={{ x: 0.5, y: 2.9 }} size={{ width: WIDTH - 1, height: 0.58 }}>
          <view
            text={`收益 ${starBar(rating.profit)}`}
            position={{ x: 0.35, y: 0 }}
            size={{ width: 5.2, height: 0.6 }}
            style={{ font: SECTION_FONT, textAlign: "left", fillStyle: PANEL.text }}
          />
          <view
            text={`通路 ${starBar(rating.access)}`}
            position={{ x: 5.9, y: 0 }}
            size={{ width: 5.2, height: 0.6 }}
            style={{ font: SECTION_FONT, textAlign: "left", fillStyle: PANEL.text }}
          />
        </view>
        <view
          text={rating.comment}
          position={{ x: 0.75, y: 3.58 }}
          size={{ width: WIDTH - 1.5, height: 0.55 }}
          style={{ font: SECTION_FONT, textAlign: "left", fillStyle: PANEL.muted }}
        />

        {this.renderSection(4.3, "本层情报")}
        {this.renderStat(5, "地图编号", mapId || "-")}
        {this.renderStat(5.62, "当前坐标", `(${pos.x || 0}, ${pos.y || 0})`)}
        {this.renderStat(6.24, "地图尺寸", `${map.width || "-"} × ${map.height || "-"}`)}

        {this.renderSection(6.9, "资源分布")}
        {this.renderStat(7.6, "怪物种类", `${monsters} 种`)}
        {this.renderStat(8.22, "道具种类", `${items} 种`)}
        {this.renderStat(8.84, "本层商店", localShops.length ? localShops.join("、") : "无")}

        <view position={{ x: 0.5, y: 9.55 }} size={{ width: WIDTH - 1, height: 0.04 }} bgColor={PANEL.line} />
        <view
          text="查看怪物"
          position={{ x: 1.2, y: 9.9 }}
          size={{ width: 4, height: 0.85 }}
          bgColor={PANEL.header}
          border={BUTTON_BORDER}
          style={{ font: BUTTON_FONT, fillStyle: PANEL.text }}
          onClick={this.onEnemyInfo}
        />
        <view
          text="返 回"
          position={{ x: 7.8, y: 9.9 }}
          size={{ width: 4, height: 0.85 }}
          bgColor={PANEL.goldBg}
          border={BUTTON_BORDER}
          style={{ font: BUTTON_FONT, fillStyle: PANEL.gold }}
          onClick={this.onClose}
        />
      </view>
    );
  },
};
