import * as save from "../../utils/save";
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
  { label: "中", stepMs: 140 },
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
        // 任意飞翔：右键直接瞬移到目标格（原作弊传送），默认关闭
        cheatMode: false,
        // 全图开放：洞察/罗盘/商店免门槛，罗盘列全部楼层、商店列全部店铺
        freeAccess: false,
        quickBattle: false,
        invincible: false,
      };
    }
    // 旧存档没有该字段时一律默认关闭，不再按本机/线上环境区分
    if (save.settings.cheatMode === undefined) {
      save.settings.cheatMode = false;
    }
    if (save.settings.freeAccess === undefined) {
      save.settings.freeAccess = false;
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
        settings.quickBattle ? "快速战斗：开" : "快速战斗：关"
      );
    } else if (key === "invincible") {
      this.$event.emit(
        "message",
        settings.invincible ? "无敌模式：开（一击必杀）" : "无敌模式：关"
      );
    } else {
      this.$event.emit("message", settings[key] ? "已开启" : "已关闭");
    }
  },

  // 单按钮在 慢 / 中 / 快 之间循环切换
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
      <view position={{ x: 0.5, y }} size={{ width: 12, height: 0.55 }} bgColor={PANEL.header}>
        <view
          text={title}
          position={{ x: 0.25, y: 0 }}
          size={{ width: 11.5, height: 0.55 }}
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
        size={{ width: 12, height: 0.72 }}
        bgColor={Math.round(y * 10) % 2 ? PANEL.stripe : undefined}
      >
        <view
          text={label}
          position={{ x: 0.25, y: 0 }}
          size={{ width: 8.4, height: 0.72 }}
          style={{ font: SECTION_FONT, textAlign: "left", fillStyle: PANEL.text }}
        />
        <view
          text={on ? "开" : "关"}
          toggleKey={toggleKey}
          position={{ x: 9.0, y: 0.06 }}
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
    const speed = SPEEDS.find((item) => item.stepMs === current) || SPEEDS[1];
    return (
      <view
        position={{ x: 0.5, y }}
        size={{ width: 12, height: 0.72 }}
        bgColor={Math.round(y * 10) % 2 ? PANEL.stripe : undefined}
      >
        <view
          text="行走速度"
          position={{ x: 0.25, y: 0 }}
          size={{ width: 4.6, height: 0.72 }}
          style={{ font: SECTION_FONT, textAlign: "left", fillStyle: PANEL.text }}
        />
        <view
          text={speed.label}
          position={{ x: 9.0, y: 0.06 }}
          size={{ width: 2.5, height: 0.6 }}
          bgColor={PANEL.goldBg}
          border={ACTIVE_BORDER}
          style={{ font: SMALL_FONT, fillStyle: PANEL.gold }}
          onClick={this.onSpeed}
        />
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
        size={{ width: 12, height: 0.72 }}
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
          position={{ x: 9.0, y: 0.06 }}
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
    const width = 13;
    const height = 11.6;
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
        {this.renderToggleRow(6.18, "快速战斗", "quickBattle", !!settings.quickBattle)}

        {this.renderSection(6.7, "测 试")}
        {this.renderToggleRow(7.32, "任意飞翔", "cheatMode", settings.cheatMode !== false)}
        {this.renderToggleRow(8.04, "全图开放", "freeAccess", !!settings.freeAccess)}
        {this.renderToggleRow(8.76, "无敌模式", "invincible", !!settings.invincible)}

        {this.renderSection(9.48, "录 像")}
        {this.renderRecordRow(10.13)}

        <view
          text="提示：录像会连起点存档一起保存，回放自动从录制时的状态重演"
          position={{ x: 0.5, y: 10.95 }}
          size={{ width: 12, height: 0.5 }}
          style={{ font: SMALL_FONT, textAlign: "left", fillStyle: PANEL.muted }}
        />
      </view>
    );
  },
};
