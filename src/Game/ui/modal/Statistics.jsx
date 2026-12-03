import { rankOf } from "@/utils/rank";
import { PANEL, PANEL_BORDER, BUTTON_BORDER, TITLE_FONT, SECTION_FONT, BUTTON_FONT } from "./theme";

// 与「设置」弹窗同一套视觉语言：深色卡片 + 金色标题 + 分区条。
// 标签左对齐、数值右对齐并高亮，不再用空格拼接造成参差不齐。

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
    if (e) {
      e.cancelBubble = true;
    }
    this.$event.emit("toggleStaticList");
  },

  renderSection(y, title) {
    return (
      <view position={{ x: 0.5, y }} size={{ width: 11, height: 0.55 }} bgColor={PANEL.header}>
        <view
          text={title}
          position={{ x: 0.25, y: 0 }}
          size={{ width: 10.5, height: 0.55 }}
          style={{ font: SECTION_FONT, textAlign: "left", fillStyle: PANEL.gold }}
        />
      </view>
    );
  },

  renderStat(y, label, value) {
    return (
      <view
        position={{ x: 0.5, y }}
        size={{ width: 11, height: 0.62 }}
        bgColor={Math.round(y * 100) % 2 ? PANEL.stripe : undefined}
      >
        <view
          text={label}
          position={{ x: 0.25, y: 0 }}
          size={{ width: 5.2, height: 0.62 }}
          style={{ font: SECTION_FONT, textAlign: "left", fillStyle: PANEL.text }}
        />
        <view
          text={String(value)}
          // 引擎的 textAlign:right 以 position.x 为文字右边缘（向左延伸）
          position={{ x: 10.75, y: 0 }}
          size={{ width: 5.25, height: 0.62 }}
          style={{ font: BUTTON_FONT, textAlign: "right", fillStyle: PANEL.gold }}
        />
      </view>
    );
  },

  render() {
    const width = 12;
    const height = 12.6;
    const save = this.getData();
    const { money, stats } = save;
    const hero = save.hero || {};
    const items = save.items || {};
    const visited = Array.isArray(stats.visited) ? stats.visited : [];
    const totalFloors = Array.isArray(save.floors) ? save.floors.length : 27;

    return (
      <view
        align="center"
        verticalAlign="middle"
        position={{
          x: this.$config.screen.width / 2,
          y: this.$config.screen.height / 2,
        }}
        size={{ width, height }}
        bgColor={PANEL.panel}
        border={PANEL_BORDER}
      >
        <view position={{ x: 0, y: 0 }} size={{ width, height: 1 }} bgColor={PANEL.header}>
          <view
            text="角色档案"
            position={{ x: 0, y: 0 }}
            size={{ width, height: 1 }}
            style={{ font: TITLE_FONT, fillStyle: PANEL.gold }}
          />
          <view
            text={rankOf(stats.kills)}
            position={{ x: width - 0.4, y: 0 }}
            size={{ width: 4, height: 1 }}
            style={{ font: SECTION_FONT, textAlign: "right", fillStyle: PANEL.muted }}
          />
        </view>
        <view position={{ x: 0, y: 1 }} size={{ width, height: 0.04 }} bgColor={PANEL.divider} />

        {this.renderSection(1.15, "角色属性")}
        {this.renderStat(1.8, "等级", `${hero.lv || 0} 级`)}
        {this.renderStat(2.42, "生命", `${hero.hp || 0} 点`)}
        {this.renderStat(3.04, "攻击", `${hero.atk || 0} 点`)}
        {this.renderStat(3.66, "防御", `${hero.def || 0} 点`)}
        {this.renderStat(4.28, "经验", `${hero.exp || 0} 点`)}

        {this.renderSection(5.0, "随身物品")}
        {this.renderStat(5.65, "金币", `${money || 0} 枚`)}
        {this.renderStat(6.27, "黄钥匙", `${items.yellowKey || 0} 把`)}
        {this.renderStat(6.89, "蓝钥匙", `${items.blueKey || 0} 把`)}
        {this.renderStat(7.51, "红钥匙", `${items.redKey || 0} 把`)}

        {this.renderSection(8.23, "冒险记录")}
        {this.renderStat(8.88, "击败怪物", `${stats.kills || 0} 只`)}
        {this.renderStat(9.5, "行走步数", `${stats.steps || 0} 步`)}
        {this.renderStat(10.12, "探索楼层", `${visited.length}/${totalFloors} 层`)}
        {this.renderStat(10.74, "游戏时长", this.formatTime(stats.startedAt))}

        <view position={{ x: 0.5, y: 11.5 }} size={{ width: 11, height: 0.04 }} bgColor={PANEL.line} />
        <view
          text="返 回"
          position={{ x: 4, y: 11.78 }}
          size={{ width: 4, height: 0.72 }}
          bgColor={PANEL.header}
          border={BUTTON_BORDER}
          style={{ font: BUTTON_FONT, fillStyle: PANEL.text }}
          onClick={this.onClose}
        />
      </view>
    );
  },
};
