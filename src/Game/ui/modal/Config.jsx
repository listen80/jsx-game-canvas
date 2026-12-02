import { font25 } from "@/constant/font";

const SPEEDS = [
  { label: "慢", stepMs: 220 },
  { label: "正常", stepMs: 140 },
  { label: "快", stepMs: 90 },
];

// 真正的设置面板：声音开关、FPS 显示、移动速度。
// 每项都写在 save.settings 里，随存档一起保存；点遮罩或「返回」关闭。
export default {
  getSettings() {
    const save = this.$state.save;
    if (!save.settings) {
      save.settings = { bgm: true, se: true, showFps: true, stepMs: 140, cheatMode: true };
    }
    // 旧存档没有该字段时默认开启作弊模式，右键立即可用
    if (save.settings.cheatMode === undefined) {
      save.settings.cheatMode = true;
    }
    return save.settings;
  },

  onToggle(key, e) {
    e.cancelBubble = true;
    const settings = this.getSettings();
    settings[key] = !settings[key];
    if (key === "bgm" || key === "se") {
      this.$sound.setEnabled(key, settings[key]);
      // 重新打开背景音乐时立刻恢复当前层 BGM，不必等到下次换层
      if (key === "bgm" && settings.bgm && this.$state.map && this.$state.map.bgm) {
        this.$sound.play("bgm", this.$state.map.bgm);
      }
    }
    this.$event.emit("message", settings[key] ? "已开启" : "已关闭");
  },

  onToggleBgm(e) {
    this.onToggle("bgm", e);
  },

  onToggleSe(e) {
    this.onToggle("se", e);
  },

  onToggleFps(e) {
    this.onToggle("showFps", e);
  },

  onSpeed(e) {
    e.cancelBubble = true;
    const settings = this.getSettings();
    const index = SPEEDS.findIndex((item) => item.stepMs === settings.stepMs);
    const next = SPEEDS[(index + 1) % SPEEDS.length];
    settings.stepMs = next.stepMs;
    this.$event.emit("message", "行走速度：" + next.label);
  },

  onToggleCheat(e) {
    this.onToggle("cheatMode", e);
  },

  onClose(e) {
    e.cancelBubble = true;
    this.$event.emit("toggleShowConfig");
  },

  renderRow(y, text, onClick) {
    return (
      <view
        text={text}
        position={{ x: 1, y }}
        size={{ width: 8, height: 1 }}
        border={{ width: 1, color: "white" }}
        style={{ font: "20px 楷体", textAlign: "left" }}
        onClick={onClick}
      />
    );
  },

  render() {
    const width = 10;
    const settings = this.getSettings();
    const onOff = (value) => (value ? "开" : "关");
    const speed = SPEEDS.find((item) => item.stepMs === settings.stepMs) || SPEEDS[1];

    return (
      <view
        align="center"
        verticalAlign="middle"
        position={{
          x: this.$config.screen.width / 2,
          y: this.$config.screen.height / 2,
        }}
        size={{ width, height: 11 }}
        bgColor="black"
        border={{ width: 2, color: "white" }}
      >
        <view
          align="center"
          text="设置"
          position={{ x: width / 2, y: 0.8 }}
          style={{ font: font25 }}
        />
        {this.renderRow(2, `背景音乐：${onOff(settings.bgm !== false)}`, this.onToggleBgm)}
        {this.renderRow(3, `音效：${onOff(settings.se !== false)}`, this.onToggleSe)}
        {this.renderRow(4, `显示 FPS：${onOff(settings.showFps !== false)}`, this.onToggleFps)}
        {this.renderRow(5, `行走速度：${speed.label}`, this.onSpeed)}
        {this.renderRow(6, `作弊模式（右键瞬移）：${onOff(settings.cheatMode !== false)}`, this.onToggleCheat)}
        {this.renderRow(8, "返回", this.onClose)}
      </view>
    );
  },
};
