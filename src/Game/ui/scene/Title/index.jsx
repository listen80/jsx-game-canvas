import Select from "@/components/Base/Select";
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
  },

  onConfirm({ event }) {
    if (event) {
      this.$event.emit(event);
    }
  },

  render() {
    return (
      <>
        <view {...this.textProps}></view>
        <Select
          style={this.style}
          position={this.position}
          size={{ height: 5, width: 3 }}
          align='center'
          options={this.options}
          onConfirm={this.onConfirm}
        ></Select>
      </>
    );
  },
};
