import Progress from "./Progress";
import { PANEL, HERO_FONT } from "../../modal/theme";

export default {
  onCreate() {
    this.textProps = {
      position: { x: this.$config.screen.width / 2, y: 4 },
      text: "Loading",
      style: {
        font: HERO_FONT,
        fillStyle: PANEL.gold,
      },
    };
  },
  render() {
    return (
      <>
        <view {...this.textProps}></view>
        <Progress />
      </>
    );
  },
};
