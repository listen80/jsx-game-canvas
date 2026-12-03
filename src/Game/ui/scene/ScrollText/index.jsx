import { PANEL, PANEL_BORDER, SECTION_FONT, SCENE_FONT } from "../../modal/theme";

export default {
  onCreate() {
    const { text } = this.$state.map;

    this.textArr = text.split("\n");

    const screenWidth = this.$config.screen.width;
    const screenHeight = this.$config.screen.height;

    this.scrollSpeed = 1;
    this.lineHeight = 1.5;

    this.scrollText = {
      position: {
        x: 1,
        y: 13,
      },
      style: {
        font: SECTION_FONT,
        textAlign: "left",
        textBaseline: "top",
        fillStyle: PANEL.text,
      },
    };

    this.continueMessage = {
      align: "center",
      verticalAlign: "middle",
      style: {
        font: SCENE_FONT,
        fillStyle: PANEL.gold,
      },
      // 命中判定按 size 的宽高计算；原来注释掉导致宽高为 0，
      // 「点击继续」永远无法命中，通关/序章卡死。给足按钮尺寸。
      size: {
        width: 8,
        height: 2,
      },
      position: {
        x: screenWidth / 2,
        y: screenHeight / 2,
      },
      bgColor: PANEL.panel,
      border: PANEL_BORDER,
    };

    this.max = this.textArr.length * this.lineHeight;
  },

  onClick() {
    this.$event.emit("startGame");
  },

  renderContinue() {
    return (
      <view
        {...this.continueMessage}
        onClick={this.onClick}
        text="点击继续"
      ></view>
    );
  },

  renderScrollText() {
    const { lineHeight } = this;
    return (
      <view {...this.scrollText}>
        {this.textArr.map((text, index) => (
          <view position={{ y: index * lineHeight }} text={text}></view>
        ))}
      </view>
    );
  },

  render() {
    const scrollTextStyle = this.scrollText.position;

    if (scrollTextStyle.y + this.max > 0) {
      scrollTextStyle.y -= this.scrollSpeed;
    } else {
      this.ready = true;
    }

    return this.ready ? this.renderContinue() : this.renderScrollText();
  },
};
