import Select from "@/components/Base/Select";
import { hasAnySave } from "@/utils/save";
import { PANEL, BUTTON_FONT, HERO_FONT } from "../../modal/theme";

export default {
  onCreate() {
    this.textProps = {
      position: { x: this.$config.screen.width / 2, y: 4 },

      text: this.$config.title,
      // 金色标题直接落在地图背景上，不再用刺眼的纯红底
      style: { font: HERO_FONT, fillStyle: PANEL.gold },
    };

    this.style = { font: BUTTON_FONT };

    this.position = {
      x: this.$config.screen.width / 2,
      y: 8,
    };

    this.options = [
      {
        text: "开始",
        event: "startGame",
      },
      {
        text: "继续",
        event: "loadGame",
      },
    ];

    // 默认选中项：有存档时高亮「继续」，没有则高亮「开始」。
    // 实际取值在 render 里按节流刷新（见 refreshDefaultIndex），
    // 因为标题组件在标题页停留期间不会重建，只靠 onCreate 会漏掉
    // 「刚存完档回到标题」这类变化。
    this.defaultIndex = hasAnySave() ? 1 : 0;
    this.checkedAt = 0;
  },

  // 存档存在与否会随「存/读档、清除槽位」变化。localStorage 读取有成本，
  // 每帧都读不划算，这里按 500ms 节流刷新一次即可。
  refreshDefaultIndex() {
    const now = Date.now();
    if (now - this.checkedAt < 500) {
      return;
    }
    this.checkedAt = now;
    this.defaultIndex = hasAnySave() ? 1 : 0;
  },

  onConfirm({ event }) {
    if (event) {
      this.$event.emit(event);
    }
  },

  render() {
    this.refreshDefaultIndex();
    return (
      <>
        <view {...this.textProps}></view>
        <Select
          style={this.style}
          position={this.position}
          size={{ height: 5, width: 3 }}
          align='center'
          activeIndex={this.defaultIndex}
          optionSize={{ width: 3, height: 1, gap: 0.3 }}
          options={this.options}
          onConfirm={this.onConfirm}
        ></Select>
      </>
    );
  },
};
