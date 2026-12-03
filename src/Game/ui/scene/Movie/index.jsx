import { PANEL, BUTTON_FONT, MOVIE_FONT } from "../../modal/theme";

const DEFAULT_DURATION = 2600;

// 数据驱动的过场场景：地图 JSON 里写 movie 数组即可，每帧可配 image / text / duration。
// 自动按 duration 播放，点击可提前推进；最后一帧结束后跳到 nextMapId（默认 MT0）。
export default {
  onCreate() {
    const map = this.$state.map || {};
    this.frames = Array.isArray(map.movie)
      ? map.movie.map((frame) =>
          typeof frame === "string" ? { text: frame } : frame || {}
        )
      : [];
    this.nextMapId = map.nextMapId || "MT0";
    this.index = 0;
    this.startedAt = Date.now();
    // 空 movie 数组在 Game/index.jsx 里仍会走本场景。旧实现直接 finished=true
    // 且 render 返回 null，既无可点击节点也不会推进，玩家卡在纯黑屏。
    // 改成渲染一个可点击的兜底出口，点一下就去 nextMapId。
    this.empty = this.frames.length === 0;
    this.finished = false;
  },

  currentDuration() {
    const frame = this.frames[this.index] || {};
    return frame.duration > 0 ? frame.duration : DEFAULT_DURATION;
  },

  next() {
    if (this.finished) {
      return;
    }
    this.index += 1;
    if (this.index >= this.frames.length) {
      this.finished = true;
      this.$event.emit("gotoMap", { mapId: this.nextMapId });
      return;
    }
    this.startedAt = Date.now();
  },

  tick() {
    if (this.finished) {
      return;
    }
    if (Date.now() - this.startedAt >= this.currentDuration()) {
      this.next();
    }
  },

  onClick(e) {
    e.cancelBubble = true;
    this.next();
  },

  renderLines(text) {
    return String(text || "")
      .split("\n")
      .map((line, index) => (
        <view
          text={line}
          position={{ x: 0, y: index * 1.3 }}
          style={{ font: MOVIE_FONT, textAlign: "center", fillStyle: PANEL.text }}
        />
      ));
  },

  renderEmpty() {
    const screen = this.$config.screen;
    return (
      <view
        position={{ x: 0, y: 0 }}
        size={{ width: screen.width, height: screen.height }}
        bgColor={PANEL.panel}
        onClick={(e) => {
          e.cancelBubble = true;
          this.$event.emit("gotoMap", { mapId: this.nextMapId });
        }}
      >
        <view
          align="center"
          verticalAlign="middle"
          position={{ x: screen.width / 2, y: screen.height / 2 }}
          text="点击继续"
          style={{ font: BUTTON_FONT, fillStyle: PANEL.gold }}
        />
      </view>
    );
  },

  render() {
    if (this.empty) {
      return this.renderEmpty();
    }
    this.tick();
    if (this.finished) {
      return null;
    }
    const frame = this.frames[this.index] || {};
    const screen = this.$config.screen;
    const lines = this.renderLines(frame.text);
    const lineHeight = 1.3;
    const textHeight = Math.max(1, lines.length * lineHeight);

    return (
      <view
        position={{ x: 0, y: 0 }}
        size={{ width: screen.width, height: screen.height }}
        bgColor={PANEL.panel}
        onClick={this.onClick}
      >
        {frame.image && (
          <view
            image={frame.image}
            position={{ x: 0, y: 0 }}
            size={{ width: screen.width, height: screen.height }}
          />
        )}
        <view
          align="center"
          verticalAlign="middle"
          position={{
            x: screen.width / 2,
            y: (screen.height - textHeight) / 2,
          }}
        >
          {lines}
        </view>
        <view
          align="center"
          text="点击继续"
          position={{ x: screen.width / 2, y: screen.height - 2 }}
          style={{ font: BUTTON_FONT, fillStyle: PANEL.gold }}
        />
      </view>
    );
  },
};
