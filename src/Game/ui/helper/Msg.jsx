import { calcLength } from "../../utils/string";
import { PANEL, BUTTON_BORDER, BUTTON_FONT } from "../modal/theme";

// 提示存活时长与最多同屏条数。
// 用毫秒计时而非帧数：帧率变化时提示时长保持稳定。
const MSG_TTL_MS = 1800;
const MSG_MAX = 3;
const ROW_HEIGHT = 1;

export default {
  onMessage(data) {
    const { width, height } = this.$config.screen;
    data = data + "";
    // 中文按 2 个字符宽度算，提示框随文案伸缩，避免长消息溢出。
    const boxWidth = Math.max(5, Math.ceil(calcLength(data) / 2) + 1);
    const msg = {
      message: data,
      // 记录创建时刻，渲染时按真实时间算剩余透明度
      bornAt: Date.now(),
      messageStyle: {
        width: boxWidth,
        border: BUTTON_BORDER,
      },
    };
    this.messages.unshift(msg);
    // 超出上限丢掉最旧的，避免连续触发时无限堆积
    if (this.messages.length > MSG_MAX) {
      this.messages.length = MSG_MAX;
    }
    // 顶部锚点：多条时从屏幕上方依次下移，互不覆盖
    this.baseY = Math.max(0.5, height / 2 - 3);
  },

  onCreate() {
    this.messages = [];
    this.baseY = 0.5;
    this.$event.on("message", this.onMessage);
  },

  onDestroy() {
    this.$event.off("message", this.onMessage);
  },

  render() {
    const now = Date.now();
    const { width } = this.$config.screen;
    this.messages = this.messages.filter((config) => now - config.bornAt < MSG_TTL_MS);
    return this.messages.map((config, index) => {
      const { message, messageStyle, bornAt } = config;
      const remain = 1 - (now - bornAt) / MSG_TTL_MS;
      // 淡入淡出：开头与结尾都偏透明，中段清晰。
      // 量化到 1/24，避免每帧改 globalAlpha 触发样式抖动；
      // alpha 不变时复用上一帧的 style 对象，减少分配。
      const alpha =
        Math.round(Math.max(0, Math.min(1, remain * 1.6, (1 - remain) * 6 + 0.4)) * 24) / 24;
      if (!config.$style || config.$alpha !== alpha) {
        config.$alpha = alpha;
        config.$style = {
          globalAlpha: alpha,
          font: BUTTON_FONT,
          fillStyle: PANEL.text,
        };
      }
      return (
        <view
          style={config.$style}
          align="center"
          text={message}
          pointerEvents="none"
          position={{ x: width / 2, y: this.baseY + index * ROW_HEIGHT }}
          size={{ height: 1, width: messageStyle.width }}
          bgColor={PANEL.toastBg}
          border={messageStyle.border}
        ></view>
      );
    });
  },
};
