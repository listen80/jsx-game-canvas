import { toggleShowAbout, toggleStaticList } from "@/events/mota";
import { gotoTitle } from "@/events/common";
import { rankOf } from "@/utils/rank";
import {
  PANEL,
  PANEL_BORDER,
  BUTTON_BORDER,
  TITLE_FONT,
  SECTION_FONT,
  BUTTON_FONT,
  DIALOG_FONT,
} from "./theme";

const WIDTH = 14;
const HEIGHT = 10;

// 简介只写玩法要点，不剧透具体楼层；数据区直接复用存档里的真实统计。
const BRIEF = [
  "魔塔是一款经典策略 RPG：攀登高塔，击败怪物，收集钥匙与装备。",
  "每次战斗都会消耗生命，攻击、防御与治疗都要精打细算。",
  "「怪物」看属性与损耗，「罗盘」直达已探索的楼层。",
  "6 份存档保存进度；作弊模式下右键地图可瞬移。",
];

export default {
  getData() {
    const save = this.$state.save;
    if (!save.stats) {
      save.stats = { kills: 0, steps: 0, visited: [], startedAt: Date.now() };
    }
    if (!save.stats.startedAt) {
      save.stats.startedAt = Date.now();
    }
    return save;
  },

  formatTime(startedAt) {
    const total = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    const pad = (n) => String(n).padStart(2, "0");
    return hours ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
  },

  onClose(e) {
    e.cancelBubble = true;
    this.$event.emit(toggleShowAbout);
  },

  // 从关于弹窗直接跳到完整角色档案
  onProfile(e) {
    e.cancelBubble = true;
    this.$state.showAbout = false;
    this.$event.emit(toggleStaticList);
  },

  // 返回标题前清掉所有游戏内弹窗，避免标题场景上残留面板
  onTitle(e) {
    e.cancelBubble = true;
    const s = this.$state;
    s.showAbout = false;
    s.showStatistics = false;
    s.showConfig = false;
    s.showEnemyInfo = false;
    s.showCompass = false;
    s.showShopList = false;
    s.showSaveSlots = false;
    s.showLoadSlots = false;
    s.showInventory = false;
    s.showFloorInfo = false;
    s.shopId = null;
    s.showBattle = false;
    this.$event.emit(gotoTitle);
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

  renderBrief(y, text) {
    return (
      <view
        text={text}
        position={{ x: 0.75, y }}
        size={{ width: WIDTH - 1.5, height: 0.5 }}
        style={{ font: SECTION_FONT, textAlign: "left", fillStyle: PANEL.text }}
      />
    );
  },

  // x 为列起点；引擎的 textAlign:right 以 position.x 为右边缘，所以右侧数值单独算坐标
  renderStat(x, y, label, value) {
    return (
      <view position={{ x, y }} size={{ width: 6, height: 0.58 }}>
        <view
          text={label}
          position={{ x: 0, y: 0 }}
          size={{ width: 3, height: 0.58 }}
          style={{ font: SECTION_FONT, textAlign: "left", fillStyle: PANEL.text }}
        />
        <view
          text={String(value)}
          position={{ x: 5.9, y: 0 }}
          size={{ width: 2.9, height: 0.58 }}
          style={{ font: BUTTON_FONT, textAlign: "right", fillStyle: PANEL.gold }}
        />
      </view>
    );
  },

  renderButton(x, text, onClick, highlight) {
    return (
      <view
        text={text}
        position={{ x, y: 8.85 }}
        size={{ width: 3.6, height: 0.85 }}
        bgColor={highlight ? PANEL.goldBg : PANEL.header}
        border={highlight ? BUTTON_BORDER : { width: 1, color: PANEL.line }}
        style={{ font: BUTTON_FONT, fillStyle: highlight ? PANEL.gold : PANEL.text }}
        onClick={onClick}
      />
    );
  },

  render() {
    const save = this.getData();
    const { hero = {}, items = {}, money = 0, stats } = save;
    const visited = Array.isArray(stats.visited) ? stats.visited : [];
    const totalFloors = Array.isArray(save.floors) ? save.floors.length : 27;
    const rank = rankOf(stats.kills || 0);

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
            text="关于魔塔"
            position={{ x: 0, y: 0 }}
            size={{ width: WIDTH, height: 1 }}
            style={{ font: TITLE_FONT, fillStyle: PANEL.gold }}
          />
          <view
            text={rank}
            position={{ x: WIDTH - 0.4, y: 0 }}
            size={{ width: 4, height: 1 }}
            style={{ font: SECTION_FONT, textAlign: "right", fillStyle: PANEL.muted }}
          />
        </view>
        <view position={{ x: 0, y: 1 }} size={{ width: WIDTH, height: 0.04 }} bgColor={PANEL.divider} />

        {this.renderSection(1.15, "游戏简介")}
        {BRIEF.map((line, index) => this.renderBrief(1.85 + index * 0.55, line))}

        {this.renderSection(4.25, "冒险概况")}
        {this.renderStat(0.5, 5.0, "等级", `${hero.lv || 0} 级`)}
        {this.renderStat(7.2, 5.0, "生命", `${hero.hp || 0} 点`)}
        {this.renderStat(0.5, 5.62, "攻击", `${hero.atk || 0} 点`)}
        {this.renderStat(7.2, 5.62, "防御", `${hero.def || 0} 点`)}
        {this.renderStat(0.5, 6.24, "金币", `${money || 0} 枚`)}
        {this.renderStat(7.2, 6.24, "击败怪物", `${stats.kills || 0} 只`)}
        {this.renderStat(0.5, 6.86, "探索楼层", `${visited.length}/${totalFloors} 层`)}
        {this.renderStat(7.2, 6.86, "游戏时长", this.formatTime(stats.startedAt))}

        <view
          text={`当前称号：${rank}`}
          position={{ x: 3, y: 7.65 }}
          size={{ width: WIDTH - 6, height: 0.7 }}
          style={{ font: DIALOG_FONT, textAlign: "center", fillStyle: PANEL.gold }}
        />
        <view position={{ x: 0.5, y: 8.5 }} size={{ width: WIDTH - 1, height: 0.04 }} bgColor={PANEL.line} />

        {this.renderButton(0.6, "角色档案", this.onProfile, false)}
        {this.renderButton(5.2, "返回标题", this.onTitle, false)}
        {this.renderButton(9.8, "返 回", this.onClose, true)}
      </view>
    );
  },
};
