import { PANEL, PANEL_BORDER, DIALOG_FONT } from "../modal/theme";

// 人物对话：收到 talk 事件后逐句显示，点击翻页，读完后继续事件链。
// 注意事件总线回调签名是 (data, mixin, next)，不是 ($state, data, next)。
export default {
  onCreate() {
    this.talks = null;
    this.index = 0;
    this.next = null;
    this.onTalk = this.onTalk.bind(this);
    this.onClick = this.onClick.bind(this);
    this.$event.on("talk", this.onTalk);
  },

  onDestroy() {
    this.$event.off("talk", this.onTalk);
  },

  onTalk(data, mixin, next) {
    const list = Array.isArray(data) ? data : [data];
    this.talks = list;
    this.index = 0;
    this.next = typeof next === "function" ? next : null;
  },

  onClick() {
    if (!this.talks) {
      return true;
    }
    this.index++;
    if (this.index >= this.talks.length) {
      const next = this.next;
      this.talks = null;
      this.index = 0;
      this.next = null;
      next && next();
    }
    return true;
  },

  render() {
    if (!this.talks || !this.talks.length) {
      return null;
    }
    const { width, height } = this.$config.screen;
    const boxWidth = width - 2;
    const boxHeight = 4;
    const text = this.talks[this.index] || "";
    // Canvas 不自动折行，按显式 \n 拆行
    const lines = String(text).split("\n");
    return (
      <view
        position={{ x: 1, y: height - boxHeight - 1 }}
        size={{ width: boxWidth, height: boxHeight }}
        bgColor={PANEL.panel}
        border={PANEL_BORDER}
        style={{ font: DIALOG_FONT, fillStyle: PANEL.text }}
        onClick={this.onClick}
      >
        {lines.map((line, i) => (
          <view
            key={i}
            text={line}
            position={{ x: 0.4, y: 0.4 + i * 1.1 }}
            size={{ width: boxWidth - 0.8, height: 1 }}
            style={{ font: DIALOG_FONT, textAlign: "left", fillStyle: PANEL.text }}
          />
        ))}
        <view
          text={this.index < this.talks.length - 1 ? "▼" : "▼ 完成"}
          position={{ x: boxWidth - 2, y: boxHeight - 1 }}
          size={{ width: 1.6, height: 1 }}
          style={{ font: DIALOG_FONT, textAlign: "right", fillStyle: PANEL.gold }}
        />
      </view>
    );
  },
};
