import { PANEL, BUTTON_FONT, MOVIE_FONT, ACTIVE_BORDER } from "../../modal/theme";

const DEFAULT_DURATION = 2600;

// 拼接视频地址：支持绝对 URL，否则按 videoBase 目录 + 文件名组合。
function joinUrl(base, name) {
  if (!name) {
    return "";
  }
  if (/^https?:\/\//.test(name)) {
    return name;
  }
  const b = (base || "").replace(/\/+$/, "");
  return b ? `${b}/${name}` : name;
}

// 数据驱动的过场场景：
// - 视频模式：地图 JSON 配 `video`（文件名）+ `videoBase`（目录，默认 Movies），
//   自动播放，播完点击画面跳到 nextMapId；
// - 帧模式（兜底）：`movie` 数组逐帧配 image / text / duration，点击推进。
export default {
  onCreate() {
    const map = this.$state.map || {};
    this.nextMapId = map.nextMapId || "MT0";
    this.fired = false;
    this.finished = false;
    // 播完后出现的入口按钮文案，地图 JSON 可覆盖，缺省「开始游戏」。
    this.buttonText = map.buttonText || "开始游戏";

    // 视频模式：地图配 video 文件名 + videoBase 目录。
    this.videoName = map.video || "";
    this.videoBase = map.videoBase || "Movies";
    this.videoEl = null;

    if (this.videoName) {
      this.setupVideo();
      return;
    }

    // 帧模式（原有兜底）
    this.frames = Array.isArray(map.movie)
      ? map.movie.map((frame) =>
          typeof frame === "string" ? { text: frame } : frame || {}
        )
      : [];
    this.nextMapId = map.nextMapId || "MT0";
    this.index = 0;
    this.startedAt = Date.now();
    this.empty = this.frames.length === 0;
  },

  setupVideo() {
    const container =
      (this.$render && this.$render.canvas && this.$render.canvas.parentNode) ||
      document.body;
    const video = document.createElement("video");
    video.src = joinUrl(this.videoBase, this.videoName);
    video.playsInline = true;
    video.preload = "auto";
    video.controls = false;
    video.style.position = "absolute";
    video.style.inset = "0";
    video.style.width = "100%";
    video.style.height = "100%";
    video.style.objectFit = "contain";
    video.style.background = "#000";
    video.style.zIndex = "5";
    video.addEventListener("ended", this.onVideoEnded);
    video.addEventListener("error", this.onVideoError);
    video.addEventListener("click", this.onVideoTap);
    this.videoEl = video;
    container.appendChild(video);
    const p = video.play();
    if (p && p.catch) {
      p.catch(() => {
        // 自动播放被浏览器拦截时静默：不抛异常打断帧循环，留在首帧等待点击兜底。
      });
    }
  },

  onVideoEnded() {
    this.finished = true;
    // 播完后把视频层藏掉，露出画布上的入口按钮（视频元素原本压在画布之上）。
    if (this.videoEl) {
      this.videoEl.pause();
      this.videoEl.style.display = "none";
    }
  },

  onVideoError() {
    // 视频尚在生成 / 加载失败：不卡死，标记为可离开，走点击兜底出口。
    this.videoError = true;
    this.finished = true;
  },

  onVideoTap() {
    this.leave();
  },

  leave() {
    if (this.fired) {
      return;
    }
    // 视频播完（或出错兜底）才允许离开；播放中点击不跳转。
    if (!this.finished) {
      return;
    }
    this.fired = true;
    this.$event.emit("gotoMap", { mapId: this.nextMapId });
  },

  onDestroy() {
    if (this.videoEl) {
      const video = this.videoEl;
      video.pause();
      video.removeEventListener("ended", this.onVideoEnded);
      video.removeEventListener("error", this.onVideoError);
      video.removeEventListener("click", this.onVideoTap);
      if (video.parentNode) {
        video.parentNode.removeChild(video);
      }
      this.videoEl = null;
    }
  },

  // ---- 帧模式（原有逻辑，视频未配置时兜底） ----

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

  renderVideo() {
    const screen = this.$config.screen;
    const btnW = 5;
    const btnH = 0.8;
    const btnY = screen.height - 1.3;
    return (
      <view
        position={{ x: 0, y: 0 }}
        size={{ width: screen.width, height: screen.height }}
        bgColor={PANEL.panel}
        onClick={this.leave}
      >
        {this.finished && (
          <view
            text={this.buttonText}
            position={{ x: screen.width / 2, y: btnY }}
            size={{ width: btnW, height: btnH }}
            align="center"
            verticalAlign="middle"
            bgColor={PANEL.goldBg}
            border={ACTIVE_BORDER}
            style={{
              font: BUTTON_FONT,
              textAlign: "center",
              fillStyle: PANEL.gold,
            }}
            onClick={this.leave}
          />
        )}
      </view>
    );
  },

  render() {
    if (this.videoName) {
      return this.renderVideo();
    }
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
