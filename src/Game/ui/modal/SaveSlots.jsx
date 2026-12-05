import {
  PANEL,
  PANEL_BORDER,
  BUTTON_BORDER,
  TITLE_FONT,
  SECTION_FONT,
  BUTTON_FONT,
  SMALL_FONT,
} from "./theme";
import { listSlots, exportSave, importSave, AUTO_SLOT_INDEX } from "../../utils/save";
import { getFloorName } from "../../utils/floorName";
import openImportDialog from "../../utils/importDialog";

// 存档 / 读档共用一个弹窗：2 列 × 3 行共 6 个槽位。
// 每个槽位显示缩略截图、楼层、等级/生命/攻防、金币钥匙与保存时间。
const THUMB_W = 8;
const THUMB_H = 4.5;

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

  // 导出：镜像 + 6 槽位打包成 JSON。优先下载文件；剪贴板不可用时降级为
  // 弹出导入对话框把文本放进去方便手动复制。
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

  formatTime(timestamp) {
    if (!timestamp) {
      return "";
    }
    const d = new Date(timestamp);
    const pad = (n) => String(n).padStart(2, "0");
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  },

  floorName(mapId) {
    const maps = this.$loader.getResource("maps") || {};
    return getFloorName(mapId, maps[mapId]);
  },

  renderLine(x, y, width, text, color = PANEL.text, font = SECTION_FONT) {
    return (
      <view
        text={text}
        position={{ x, y }}
        size={{ width, height: 0.44 }}
        style={{ font, textAlign: "left", fillStyle: color }}
      />
    );
  },

  renderCard(index, slot, x, y) {
    const data = slot && slot.save;
    const hero = (data && data.hero) || {};
    const items = (data && data.items) || {};
    const shotKey = slot && this.ensureShot(index, slot.shot);
    // 第 6 位是自动存档（战斗/开门/换层前系统自动快照），不可手动覆盖
    const isAuto = index === AUTO_SLOT_INDEX;
    const title = isAuto ? "自动存档" : `存档 ${index + 1}`;

    return (
      <view
        position={{ x, y }}
        size={{ width: 8.2, height: 3 }}
        bgColor={slot ? PANEL.stripe : PANEL.emptyBg}
        border={BUTTON_BORDER}
        onClick={this.onSlotClick}
        index={index}
      >
        {this.renderLine(0.2, 0.08, 3, title, PANEL.gold, BUTTON_FONT)}
        {slot ? (
          <view
            image={shotKey || undefined}
            bgColor={shotKey ? undefined : PANEL.offBg}
            position={{ x: 0.2, y: 0.52 }}
            size={{ width: THUMB_W * 0.4, height: THUMB_H * 0.4 }}
            spixelRatio={{ swidth: THUMB_W, sheight: THUMB_H }}
            border={BUTTON_BORDER}
          >
            {shotKey ? null : (
              <view
                text="无截图"
                position={{ x: 0, y: 0 }}
                size={{ width: THUMB_W * 0.4, height: THUMB_H * 0.4 }}
                style={{ font: SECTION_FONT, fillStyle: PANEL.muted }}
              />
            )}
          </view>
        ) : (
          <view
            text={isAuto ? "暂无自动存档" : "空存档"}
            position={{ x: 0.2, y: 1.3 }}
            size={{ width: 3.2, height: 0.5 }}
            bgColor={PANEL.emptyBg}
            border={BUTTON_BORDER}
            style={{ font: SECTION_FONT, fillStyle: PANEL.muted }}
          />
        )}

        {slot ? (
          <>
            {this.renderLine(3.6, 0.52, 4.4, `楼层：${this.floorName(data.mapId)}`)}
            {this.renderLine(3.6, 1.02, 4.4, `等级 ${hero.lv || 0} · 生命 ${hero.hp || 0}`)}
            {this.renderLine(3.6, 1.52, 4.4, `攻击 ${hero.atk || 0} · 防御 ${hero.def || 0}`)}
            {this.renderLine(3.6, 2.02, 4.4, `金币 ${data.money || 0} · 钥 ${items.yellowKey || 0}/${items.blueKey || 0}/${items.redKey || 0}`, PANEL.text, SMALL_FONT)}
            {this.renderLine(0.2, 2.55, 6, this.formatTime(slot.savedAt), PANEL.muted, SECTION_FONT)}
            <view
              text="清除"
              position={{ x: 6.6, y: 0.06 }}
              size={{ width: 1.4, height: 0.45 }}
              bgColor={PANEL.dangerBg}
              border={BUTTON_BORDER}
              style={{ font: SMALL_FONT, fillStyle: PANEL.danger }}
              onClick={this.onClear}
              index={index}
            />
          </>
        ) : null}
      </view>
    );
  },

  render() {
    const width = 18;
    const height = 12.2;
    const mode = this.isSaveMode() ? "save" : "load";
    const slots = listSlots();
    const hint =
      mode === "save"
        ? "点击存档位保存当前进度（会覆盖原存档）；第 6 位为自动存档，系统自动更新"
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
      >
        <view position={{ x: 0, y: 0 }} size={{ width, height: 1 }} bgColor={PANEL.header}>
          <view
            text={mode === "save" ? "存档" : "读档"}
            position={{ x: 0, y: 0 }}
            size={{ width, height: 1 }}
            style={{ font: TITLE_FONT, fillStyle: PANEL.gold }}
          />
        </view>
        <view position={{ x: 0, y: 1 }} size={{ width, height: 0.04 }} bgColor={PANEL.divider} />
        {this.renderLine(0.5, 1.12, 17, hint, PANEL.muted, SECTION_FONT)}

        {slots.map((slot, index) =>
          this.renderCard(
            index,
            slot,
            index % 2 === 0 ? 0.5 : 9.3,
            1.6 + Math.floor(index / 2) * (3 + 0.25)
          )
        )}

        <view position={{ x: 0.5, y: 11.25 }} size={{ width: 17, height: 0.04 }} bgColor={PANEL.line} />
        <view
          text="导 出"
          position={{ x: 1.2, y: 11.45 }}
          size={{ width: 3.4, height: 0.7 }}
          bgColor={PANEL.header}
          border={BUTTON_BORDER}
          style={{ font: BUTTON_FONT, fillStyle: PANEL.text }}
          onClick={this.onExport}
        />
        <view
          text="返 回"
          position={{ x: 6.5, y: 11.45 }}
          size={{ width: 5, height: 0.7 }}
          bgColor={PANEL.header}
          border={BUTTON_BORDER}
          style={{ font: BUTTON_FONT, fillStyle: PANEL.text }}
          onClick={this.onClose}
        />
        <view
          text="导 入"
          position={{ x: 13.4, y: 11.45 }}
          size={{ width: 3.4, height: 0.7 }}
          bgColor={PANEL.header}
          border={BUTTON_BORDER}
          style={{ font: BUTTON_FONT, fillStyle: PANEL.text }}
          onClick={this.onImport}
        />
      </view>
    );
  },
};
