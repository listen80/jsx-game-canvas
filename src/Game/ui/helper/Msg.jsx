import { calcLength } from "../../utils/string";
import { PANEL, BUTTON_BORDER, BUTTON_FONT } from "../modal/theme";

export default {
  onMessage(data) {
    const { width } = this.$config.screen;
    data = data + "";
    // 中文按 2 个字符宽度算，提示框随文案伸缩，避免长消息溢出。
    const boxWidth = Math.max(5, Math.ceil(calcLength(data) / 2) + 1);
    const msg = {
      message: data,
      tick: 60,
      messageStyle: {
        position: {
          x: width / 2,
        },
        width: boxWidth,
        border: BUTTON_BORDER,
      },
    };
    this.messages.unshift(msg);
  },

  onCreate() {
    this.messages = [];
    this.$event.on("message", this.onMessage);
  },

  onDestroy() {
    this.$event.off("message", this.onMessage);
  },

  calc() {
    this.messages = this.messages.filter((config) => {
      config.tick--;
      return config.tick > 0;
    });
  },

  render() {
    this.calc();
    return this.messages.map((config, index) => {
      const { message, messageStyle, tick } = config;
      const style = {
        globalAlpha: tick / 60,
        font: BUTTON_FONT,
        fillStyle: PANEL.text,
      };
      return (
        <view
          style={style}
          align="center"
          text={message}
          position={messageStyle.position}
          size={{ height: 1, width: messageStyle.width }}
          bgColor={PANEL.toastBg}
          border={messageStyle.border}
        ></view>
      );
    });
  },
};
