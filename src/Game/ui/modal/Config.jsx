import * as save from "../../utils/save";
import { isDev } from "../../utils/dev";
import { isOutsidePanel } from "../../utils/modals";
import {
  isRecording,
  isReplaying,
  hasRecording,
  startRecording,
  stopRecording,
  playRecording,
} from "../../utils/recording";

import {
  PANEL,
  PANEL_BORDER,
  BUTTON_BORDER,
  ACTIVE_BORDER,
  ON_BORDER,
  OFF_BORDER,
  TITLE_FONT,
  SECTION_FONT,
  BUTTON_FONT,
  SMALL_FONT,
} from "./theme";

const SPEEDS = [
  { label: "慢", stepMs: 220 },
  { label: "正常", stepMs: 140 },
  { label: "快", stepMs: 90 },
];

// 设置面板：声音 / 画面 / 操作三个分区，开关与速度都可直接点选。
// 运行时读 save.settings，改动另存到独立 localStorage 键（不随存档走）；
// 点按钮或「返回」关闭。
export default {
  getSettings() {
    const save = this.$state.save;
    if (!save.settings) {
      save.settings = {
        bgm: true,
        se: true,
        // FPS 默认不显示：只有玩家在设置里主动打开才画右上角数字
        showFps: false,
        stepMs: 140,
        // dev 模式（本机）默认开启作弊传送；线上默认关闭
        cheatMode: isDev(),
        quickBattle: false,
        invincible: false,
      };
    }
    // 旧存档没有该字段时：dev 默认开、线上默认关
    if (save.settings.cheatMode === undefined) {
      save.settings.cheatMode = isDev();
    }
    // 旧存档默认关闭快速战斗，保留原来的战斗面板体验
    if (save.settings.quickBattle === undefined) {
      save.settings.quickBattle = false;
    }
    // 无敌是主动开的特权，旧存档一律默认关
    if (save.settings.invincible === undefined) {
      save.settings.invincible = false;
    }
    return save.settings;
  },

  onToggle(e) {
    e.cancelBubble = true;
    const key = e.props?.toggleKey;
    if (!key) {
      return;
    }
    const settings = this.getSettings();
    settings[key] = !settings[key];
    save.saveSettings(settings);
    if (key === "bgm" || key === "se") {
      this.$sound.setEnabled(key, settings[key]);
      // 重新打开背景音乐时立刻恢复当前层 BGM，不必等到下次换层
      if (key === "bgm" && settings.bgm && this.$state.map && this.$state.map.bgm) {
        this.$sound.play("bgm", this.$state.map.bgm);
      }
    }
    if (key === "quickBattle") {
      this.$event.emit(
        "message",
        settings.quickBattle ? "快速战斗：开（直接结算）" : "快速战斗：关（显示面板）"
      );
    } else if (key === "invincible") {
      this.$event.emit(
        "message",
        settings.invincible ? "无敌模式：开（战斗不扣血）" : "无敌模式：关"
      );
    } else {
      this.$event.emit("message", settings[key] ? "已开启" : "已关闭");
    }
  },

  onSpeedSet(e) {
    e.cancelBubble = true;
    const stepMs = e.props?.speedMs;
    if (!stepMs) {
      return;
    }
    const settings = this.getSettings();
    settings.stepMs = stepMs;
    save.saveSettings(settings);
    const speed = SPEEDS.find((item) => item.stepMs === stepMs) || SPEEDS[1];
    this.$event.emit("message", "行走速度：" + speed.label);
  },

  // 保留循环切换入口，供外部事件直接调用（面板内已改为三选一按钮）
  onSpeed(e) {
    if (e) {
      e.cancelBubble = true;
    }
    const settings = this.getSettings();
    const index = SPEEDS.findIndex((item) => item.stepMs === settings.stepMs);
    const next = SPEEDS[(index + 1) % SPEEDS.length];
    settings.stepMs = next.stepMs;
    save.saveSettings(settings);
    this.$event.emit("message", "行走速度：" + next.label);
  },

  onRecord(e) {
    e.cancelBubble = true;
    const action = e.props?.recordAction;
    if (action === "toggle") {
      if (isRecording()) {
        stopRecording(this.$event);
      } else {
        // 带上 $state：录制时要把起点存档一起存下来，回放才能自动复原
        startRecording(this.$event, this.$state);
      }
    } else if (action === "play") {
      playRecording(this.$event);
    }
  },

  onClose(e) {
    if (e) {
      e.cancelBubble = true;
    }
    this.$event.emit("toggleShowConfig");
  },

  // 面板内部点击不冒泡到遮罩
  onPanelClick(e) {
    if (e) {
      e.cancelBubble = true;
    }
    // 命中框可能落在面板外（见 isOutsidePanel 注释），按真实矩形兜底关闭
    if (isOutsidePanel(e, this.$config.screen, this.panelSize)) {
      this.$event.emit("toggleShowConfig");
    }
  },

  renderSection(y, title) {
    return (
      <view position={{ x: 0.5, y }} size={{ width: 11, height: 0.55 }} bgColor={PANEL.header}>
        <view
          text={title}
          position={{ x: 0.25, y: 0 }}
          size={{ width: 10.5, height: 0.55 }}
          style={{ font: SECTION_FONT, textAlign: "left", fillStyle: PANEL.gold }}
        />
      </view>
    );
  },

  renderToggleRow(y, label, toggleKey, value) {
    const on = !!value;
    return (
      <view
        position={{ x: 0.5, y }}
        size={{ width: 11, height: 0.72 }}
        bgColor={Math.round(y * 10) % 2 ? PANEL.stripe : undefined}
      >
        <view
          text={label}
          position={{ x: 0.25, y: 0 }}
          size={{ width: 7.6, height: 0.72 }}
          style={{ font: SECTION_FONT, textAlign: "left", fillStyle: PANEL.text }}
        />
        <view
          text={on ? "开" : "关"}
          toggleKey={toggleKey}
          position={{ x: 8.2, y: 0.06 }}
          size={{ width: 2.5, height: 0.6 }}
          bgColor={on ? PANEL.onBg : PANEL.offBg}
          border={on ? ON_BORDER : OFF_BORDER}
          style={{ font: SECTION_FONT, fillStyle: on ? PANEL.on : PANEL.off }}
          onClick={this.onToggle}
        />
      </view>
    );
  },

  renderSpeedRow(y, current) {
    return (
      <view
        position={{ x: 0.5, y }}
        size={{ width: 11, height: 0.72 }}
        bgColor={Math.round(y * 10) % 2 ? PANEL.stripe : undefined}
      >
        <view
          text="行走速度"
          position={{ x: 0.25, y: 0 }}
          size={{ width: 4.6, height: 0.72 }}
          style={{ font: SECTION_FONT, textAlign: "left", fillStyle: PANEL.text }}
        />
        {SPEEDS.map((speed, index) => {
          const active = speed.stepMs === current;
          return (
            <view
              text={speed.label}
              speedMs={speed.stepMs}
              position={{ x: 5.1 + index * 1.95, y: 0.06 }}
              size={{ width: 1.75, height: 0.6 }}
              bgColor={active ? PANEL.goldBg : PANEL.offBg}
              border={active ? ACTIVE_BORDER : BUTTON_BORDER}
              style={{ font: SMALL_FONT, fillStyle: active ? PANEL.gold : PANEL.muted }}
              onClick={this.onSpeedSet}
            />
          );
        })}
      </view>
    );
  },

  renderRecordRow(y) {
    const recording = isRecording();
    const replaying = isReplaying();
    const canPlay = hasRecording() && !recording && !replaying;
    return (
      <view
        position={{ x: 0.5, y }}
        size={{ width: 11, height: 0.72 }}
        bgColor={Math.round(y * 10) % 2 ? PANEL.stripe : undefined}
      >
        <view
          text={replaying ? "回放中" : recording ? "录制中" : "输入序列录像"}
          position={{ x: 0.25, y: 0 }}
          size={{ width: 4.5, height: 0.72 }}
          style={{ font: SECTION_FONT, textAlign: "left", fillStyle: recording ? PANEL.gold : PANEL.text }}
        />
        <view
          text={recording ? "停存" : "录制"}
          recordAction="toggle"
          position={{ x: 5.0, y: 0.06 }}
          size={{ width: 2.9, height: 0.6 }}
          bgColor={recording ? PANEL.goldBg : PANEL.offBg}
          border={recording ? ACTIVE_BORDER : BUTTON_BORDER}
          style={{ font: SMALL_FONT, fillStyle: recording ? PANEL.gold : PANEL.text }}
          onClick={this.onRecord}
        />
        <view
          text="回放"
          recordAction="play"
          position={{ x: 8.2, y: 0.06 }}
          size={{ width: 2.4, height: 0.6 }}
          bgColor={canPlay ? PANEL.onBg : PANEL.offBg}
          border={BUTTON_BORDER}
          style={{ font: SMALL_FONT, fillStyle: canPlay ? PANEL.on : PANEL.muted }}
          onClick={this.onRecord}
        />
      </view>
    );
  },

  render() {
    const width = 12;
    const height = 10.85;
    // 供 onPanelClick 复算面板矩形（见 isOutsidePanel）
    this.panelSize = { width, height };
    const settings = this.getSettings();

    return (
      <view
        align="center"
        verticalAlign="middle"
        position={{
          x: this.$config.screen.width / 2,
          y: this.$config.screen.height / 2,
        }}
        size={{ width, height }}
        bgColor={PANEL.panel}
        border={PANEL_BORDER}
        onClick={this.onPanelClick}
      >
        <view position={{ x: 0, y: 0 }} size={{ width, height: 1 }} bgColor={PANEL.header}>
          <view
            text="设 置"
            position={{ x: 0, y: 0 }}
            size={{ width, height: 1 }}
            style={{ font: TITLE_FONT, fillStyle: PANEL.gold }}
          />
        </view>
        <view position={{ x: 0, y: 1 }} size={{ width, height: 0.04 }} bgColor={PANEL.divider} />

        {this.renderSection(1.15, "声 音")}
        {this.renderToggleRow(1.8, "背景音乐", "bgm", settings.bgm !== false)}
        {this.renderToggleRow(2.52, "音  效", "se", settings.se !== false)}

        {this.renderSection(3.34, "画 面")}
        {this.renderToggleRow(3.99, "显示 FPS", "showFps", settings.showFps === true)}

        {this.renderSection(4.81, "操 作")}
        {this.renderSpeedRow(5.46, settings.stepMs)}
        {this.renderToggleRow(6.18, "作弊模式（右键瞬移）", "cheatMode", settings.cheatMode !== false)}
        {this.renderToggleRow(6.9, "快速战斗（跳过战斗面板）", "quickBattle", !!settings.quickBattle)}
        {this.renderToggleRow(7.62, "无敌模式（战斗不扣血）", "invincible", !!settings.invincible)}

        {this.renderSection(8.34, "录 像")}
        {this.renderRecordRow(8.99)}

        <view
          text="提示：录像会连起点存档一起保存，回放自动从录制时的状态重演"
          position={{ x: 0.5, y: 9.85 }}
          size={{ width: 11, height: 0.5 }}
          style={{ font: SMALL_FONT, textAlign: "left", fillStyle: PANEL.muted }}
        />
      </view>
    );
  },
};
