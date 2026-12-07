import {
  PANEL,
  PANEL_BORDER,
  BUTTON_BORDER,
  TITLE_FONT,
  SECTION_FONT,
  BUTTON_FONT,
  SMALL_FONT,
  MINI_FONT,
} from "./theme";
import { listSlots, exportSave, importSave, AUTO_SLOT_INDEX } from "../../utils/save";
import { getFloorName } from "../../utils/floorName";
import { isOutsidePanel } from "../../utils/modals";
import openImportDialog from "../../utils/importDialog";

// 存档 / 读档共用一个弹窗：2 列 × 2 行共 4 个槽位（前 3 个手动，最后一个是自动）。
// 每个槽位：首行「存档 N + 保存时间」，左侧大缩略图，右侧四行数值（楼层 / 等级 / 金币 / 经验）。
const WIDTH = 18.4;
const CARD_W = 8.5;
const CARD_H = 3.1;
const THUMB_W = 4.3;
const THUMB_H = 2.42;
const STATS_X = 4.85;
const ROW_GAP = 0.28;
const CARDS_Y = 1.66;

export default {
  onCreate() {
    this.shotCache = Object.create(null);
  },

  isSaveMode() {
    return this.props.mode === "save";
  },

  onClose(e) {
    if (e) {
      e.cancelBubble = true;
    }
    this.$event.emit(this.isSaveMode() ? "toggleSaveSlots" : "toggleLoadSlots");
  },

  onSlotClick(e) {
    e.cancelBubble = true;
    const index = e.props.index;
    this.$event.emit(this.isSaveMode() ? "saveToSlot" : "loadFromSlot", index);
  },

  onClear(e) {
    e.cancelBubble = true;
    this.$event.emit("clearSaveSlot", e.props.index);
  },

  // 面板内部点击不冒泡到遮罩
  onPanelClick(e) {
    if (e) {
      e.cancelBubble = true;
    }
    // 命中框可能落在面板外（见 isOutsidePanel 注释），按真实矩形兜底关闭
    if (isOutsidePanel(e, this.$config.screen, this.panelSize)) {
      const { mode } = this.props;
      this.$state[mode === "save" ? "showSaveSlots" : "showLoadSlots"] = false;
    }
  },

  // 导出：镜像 + 槽位打包成 JSON。优先下载文件；浏览器限制下载时提示失败。
  onExport(e) {
    e.cancelBubble = true;
    const json = JSON.stringify(exportSave());
    const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
    try {
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `mota-save-${stamp}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
      this.$event.emit("message", "存档已导出为 JSON 文件");
    } catch (error) {
      this.$event.emit("message", "导出失败（浏览器限制了下载）");
    }
  },

  // 导入：打开 DOM 粘贴框，确认后校验并写入镜像与槽位
  onImport(e) {
    e.cancelBubble = true;
    openImportDialog({
      onConfirm: (data) => {
        const error = importSave(data);
        if (error) {
          this.$sound && this.$sound.play("se", "sell.mp3");
          this.$event.emit("message", `导入失败：${error}`);
          return;
        }
        this.$sound && this.$sound.play("se", "load.mp3");
        this.$event.emit("message", "导入成功（读档界面可查看槽位）");
      },
    });
  },

  // data: URL 解码成 Image 后注册进 Loader 的图片表，渲染时按 image key 取用。
  // 同一槽位的图片解码一次即可，避免 render() 每帧重建 Image。
  ensureShot(index, shot) {
    if (!shot) {
      return null;
    }
    const key = `saveShot${index}`;
    let entry = this.shotCache[index];
    if (!entry || entry.url !== shot) {
      const img = new Image();
      entry = { url: shot, img, ready: false };
      this.shotCache[index] = entry;
      img.onload = () => {
        // 同一槽位连续快速覆盖保存时，旧图可能后解码完成；只让最后一次生效
        if (this.shotCache[index] !== entry) {
          return;
        }
        entry.ready = true;
        const images = this.$loader.getResource("image");
        if (images) {
          images[key] = img;
        }
      };
      img.src = shot;
    }
    return entry.ready ? key : null;
  },

  // 卡片首行只放得下 11 个字（13px 字体、8.5 格宽），完整年月日会顶出卡片
  // 盖住右上角的「清除」按钮，所以这里用紧凑格式：今年只显示「月-日 时:分」。
  formatTime(timestamp) {
    if (!timestamp) {
      return "";
    }
    const d = new Date(timestamp);
    const pad = (n) => String(n).padStart(2, "0");
    const md = `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    return d.getFullYear() === new Date().getFullYear()
      ? md
      : `${String(d.getFullYear()).slice(2)}/${md}`;
  },

  floorName(mapId) {
    const maps = this.$loader.getResource("maps") || {};
    return getFloorName(mapId, maps[mapId]);
  },

  renderLine(x, y, width, text, color = PANEL.text, font = SECTION_FONT, height = 0.44) {
    return (
      <view
        text={text}
        position={{ x, y }}
        size={{ width, height }}
        style={{ font, textAlign: "left", fillStyle: color }}
      />
    );
  },

  // 右侧四行数值：只留楼层 / 等级 / 金币 / 经验，避免长文本顶出卡片。
  // 起始 y 从 0.66 起（而不是 0.6），与右上角「清除」按钮之间留一条缝。
  renderStats(data, hero) {
    return (
      <>
        {this.renderLine(STATS_X, 0.66, 3.4, `楼层　${this.floorName(data.mapId)}`)}
        {this.renderLine(STATS_X, 1.18, 3.4, `等级　${hero.lv || 0}`)}
        {this.renderLine(STATS_X, 1.7, 3.4, `金币　${data.money || 0}`)}
        {this.renderLine(STATS_X, 2.22, 3.4, `经验　${hero.exp || 0}`)}
      </>
    );
  },

  renderCard(index, slot, x, y) {
    const data = slot && slot.save;
    const hero = (data && data.hero) || {};
    const shotKey = slot && this.ensureShot(index, slot.shot);
    // 第 4 位是自动存档（战斗/开门/换层前系统自动快照），不可手动覆盖
    const isAuto = index === AUTO_SLOT_INDEX;
    const title = isAuto ? "自动存档" : `存档 ${index + 1}`;

    return (
      <view
        position={{ x, y }}
        size={{ width: CARD_W, height: CARD_H }}
        bgColor={slot ? PANEL.stripe : PANEL.emptyBg}
        border={BUTTON_BORDER}
        onClick={this.onSlotClick}
        index={index}
      >
        {this.renderLine(0.22, 0.1, 2.2, title, isAuto ? PANEL.muted : PANEL.gold, BUTTON_FONT, 0.5)}
        {/* 时间紧跟在标题右侧、右上留给「清除」：12px 字体约 0.38 格/字，11 字≈4.2 格 */}
        {slot
          ? this.renderLine(2.35, 0.16, 4.2, this.formatTime(slot.savedAt), PANEL.muted, MINI_FONT, 0.4)
          : null}

        {/* 缩略图：16:9，按真实比例裁好再缩放，不再是压扁的整屏 */}
        <view
          image={shotKey || undefined}
          bgColor={shotKey ? undefined : PANEL.offBg}
          position={{ x: 0.22, y: 0.64 }}
          size={{ width: THUMB_W, height: THUMB_H }}
          spixelRatio={{ swidth: 16, sheight: 9 }}
          border={BUTTON_BORDER}
        >
          {slot && shotKey ? null : (
            <view
              text={slot ? "自动记录 · 无截图" : isAuto ? "暂无自动存档" : "空存档"}
              position={{ x: 0, y: 0 }}
              size={{ width: THUMB_W, height: THUMB_H }}
              style={{ font: SMALL_FONT, fillStyle: PANEL.muted }}
            />
          )}
        </view>

        {slot ? (
          <>
            {this.renderStats(data, hero)}
            <view
              text="清除"
              position={{ x: 6.9, y: 0.08 }}
              size={{ width: 1.4, height: 0.42 }}
              bgColor={PANEL.dangerBg}
              border={BUTTON_BORDER}
              style={{ font: SMALL_FONT, fillStyle: PANEL.danger }}
              onClick={this.onClear}
              index={index}
            />
          </>
        ) : (
          <view
            text={isAuto ? "每层 / 战斗前自动记录" : "点击保存当前进度"}
            position={{ x: STATS_X, y: 1.4 }}
            size={{ width: 3.4, height: 0.5 }}
            style={{ font: SMALL_FONT, fillStyle: PANEL.muted, textAlign: "left" }}
          />
        )}
      </view>
    );
  },

  render() {
    const width = WIDTH;
    const height = CARDS_Y + CARD_H * 2 + ROW_GAP + 1.6;
    // 供 onPanelClick 复算面板矩形（见 isOutsidePanel）
    this.panelSize = { width, height };
    const mode = this.isSaveMode() ? "save" : "load";
    const slots = listSlots();
    const hint =
      mode === "save"
        ? "点击存档位保存当前进度（覆盖原有记录）；第 4 位为自动存档"
        : "点击存档位读取进度";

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
        <view position={{ x: 0, y: 0 }} size={{ width, height: 0.95 }} bgColor={PANEL.header}>
          <view
            text={mode === "save" ? "存档" : "读档"}
            position={{ x: 0, y: 0 }}
            size={{ width, height: 0.95 }}
            style={{ font: TITLE_FONT, fillStyle: PANEL.gold }}
          />
        </view>
        <view position={{ x: 0, y: 0.95 }} size={{ width, height: 0.04 }} bgColor={PANEL.divider} />
        {this.renderLine(0.6, 1.08, 17, hint, PANEL.muted, SMALL_FONT, 0.4)}

        {slots.map((slot, index) =>
          this.renderCard(
            index,
            slot,
            index % 2 === 0 ? 0.6 : 0.6 + CARD_W + 0.2,
            CARDS_Y + Math.floor(index / 2) * (CARD_H + ROW_GAP)
          )
        )}

        {/* 分隔线与底部按钮之间留出下边距，不再是按钮压着外框 */}
        <view position={{ x: 0.6, y: height - 1.5 }} size={{ width: width - 1.2, height: 0.04 }} bgColor={PANEL.line} />
        <view
          text="导 出"
          position={{ x: 2.2, y: height - 1.2 }}
          size={{ width: 3.6, height: 0.7 }}
          bgColor={PANEL.header}
          border={BUTTON_BORDER}
          style={{ font: BUTTON_FONT, fillStyle: PANEL.text }}
          onClick={this.onExport}
        />
        <view
          text="导 入"
          position={{ x: width - 5.8, y: height - 1.2 }}
          size={{ width: 3.6, height: 0.7 }}
          bgColor={PANEL.header}
          border={BUTTON_BORDER}
          style={{ font: BUTTON_FONT, fillStyle: PANEL.text }}
          onClick={this.onImport}
        />
      </view>
    );
  },
};
