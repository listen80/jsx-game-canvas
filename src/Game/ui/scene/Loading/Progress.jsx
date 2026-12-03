import { PANEL, BUTTON_BORDER } from "../../modal/theme";

export default {
  onCreate() {
    const { $config } = this;
    const y = 9;
    const width = 7;
    const height = 0.2;

    this.progressBar = {
      align: "center",
      position: {
        x: $config.screen.width / 2,
        y,
      },
      size: {
        width,
        height,
      },
      bgColor: PANEL.offBg,
      border: BUTTON_BORDER,
    };

    this.progress = {
      size: {
        height,
      },
      bgColor: PANEL.gold,
    };
  },

  getProgressOn() {
    const { $loader } = this;
    const rate = $loader.total ? $loader.loaded / $loader.total : 0;
    this.progress.size.width = this.progressBar.size.width * rate;
  },

  render() {
    this.getProgressOn();
    const { progressBar, progress } = this;

    return (
      <view {...progressBar}>
        <view {...progress}></view>
      </view>
    );
  },
};
