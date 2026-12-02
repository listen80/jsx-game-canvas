import { font25 } from "@/constant/font";

// 真正的统计面板：角色属性、道具、战斗与探索进度。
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

  renderRow(y, text) {
    return (
      <view
        text={text}
        position={{ x: 1, y }}
        size={{ width: 8, height: 1 }}
        style={{ font: "18px 楷体", textAlign: "left" }}
      />
    );
  },

  render() {
    const width = 10;
    const save = this.getData();
    const { money, stats } = save;
    const hero = save.hero || {};
    const items = save.items || {};
    const visited = Array.isArray(stats.visited) ? stats.visited : [];

    return (
      <view
        align="center"
        verticalAlign="middle"
        position={{
          x: this.$config.screen.width / 2,
          y: this.$config.screen.height / 2,
        }}
        size={{ width, height: 11 }}
        bgColor="black"
        border={{ width: 2, color: "white" }}
      >
        <view
          align="center"
          text="角色统计"
          position={{ x: width / 2, y: 0.8 }}
          style={{ font: font25 }}
        />
        {this.renderRow(2, `等级 ${hero.lv}    生命 ${hero.hp}`)}
        {this.renderRow(3, `攻击 ${hero.atk}    防御 ${hero.def}`)}
        {this.renderRow(4, `经验 ${hero.exp}    金币 ${money}`)}
        {this.renderRow(5, `黄钥匙 ${items.yellowKey}  蓝钥匙 ${items.blueKey}`)}
        {this.renderRow(6, `红钥匙 ${items.redKey}    击杀 ${stats.kills || 0}`)}
        {this.renderRow(7, `步数 ${stats.steps || 0}`)}
        {this.renderRow(8, `探索楼层 ${visited.length}/${save.floors.length}`)}
        {this.renderRow(9, `游戏时长 ${this.formatTime(stats.startedAt)}`)}
      </view>
    );
  },
};
