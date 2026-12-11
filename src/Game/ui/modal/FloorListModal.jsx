import Grid from "@/components/Data/Grid";
import { getFloorName, fallbackFloorName } from "@/utils/floorName";
import { visitedFloors, isFreeAccess } from "@/utils/unlock";
import { isOutsidePanel } from "@/utils/modals";
import {
  PANEL,
  PANEL_BORDER,
  BUTTON_BORDER,
  ACTIVE_BORDER,
  TITLE_FONT,
  SECTION_FONT,
  BUTTON_FONT,
  LIST_FONT,
} from "@/ui/modal/theme";

// 地图 JSON 按需加载，弹窗刚打开时可能还没拿到全部 name。
// 这里给出与 JSON 一致的中文兜底，避免先闪一屏 MT0/MT1 这样的英文 id。
// 楼层名统一走 floorName 工具（23 层支线用「炎 / 冰」）。
function fallbackName(id) {
  return fallbackFloorName(id);
}

// 楼层列表类弹窗（罗盘）的唯一差异只有标题、宽度、网格偏移和关闭事件，
// 统一由此工厂生成，避免多份副本各自漂移。
export function createFloorListModal({
  title,
  width,
  height = 11,
  gridWidth = width - 1,
  gridHeight = height,
  gridY = 1.8,
  columns = 3,
  itemWidth = 3,
  itemHeight = 0.7,
  gap = 0.15,
  itemFont = LIST_FONT,
  toggleEvent,
}) {
  const stepX = itemWidth + gap;
  const stepY = itemHeight + gap;
  const rowWidth = columns * itemWidth + (columns - 1) * gap;
  const startX = (gridWidth - rowWidth) / 2;

  return {
    onCreate() {
      this.floorNames = Object.create(null);
      this.pendingFloors = new Set();
      this.activeIndex = 0;
      // 挂给键盘通路：罗盘支持方向键切换高亮、空格确认、Esc 关闭。
      this.$state.modalSelectRef = this;
    },

    onDestroy() {
      if (this.$state.modalSelectRef === this) {
        this.$state.modalSelectRef = null;
      }
    },

    // 「全图开放」列出配置里的全部楼层；正常模式只列到过的。
    visibleFloors() {
      const all = this.$config && this.$config.save && this.$config.save.floors;
      return visitedFloors(this.$state, all);
    },

    // 地图 JSON 按需加载；这里只补 name，不走 gotoMap，避免切层/播 BGM。
    // render 每帧都会调用，pendingFloors 防止同一层重复 fetch。
    // 列表只含玩家到过的楼层（见 utils/unlock），没去过的层不必预取名字。
    ensureFloorNames() {
      const maps = this.$loader.getResource("maps") || {};
      this.visibleFloors().forEach((id) => {
        if (maps[id]) {
          this.floorNames[id] = getFloorName(id, maps[id]);
          return;
        }
        if (this.floorNames[id] || this.pendingFloors.has(id)) return;
        this.pendingFloors.add(id);
        this.$loader
          .loadMapMeta(id)
          .then((map) => {
            this.floorNames[id] = getFloorName(id, map);
          })
          .catch(() => {
            this.floorNames[id] = fallbackName(id);
          })
          .finally(() => {
            this.pendingFloors.delete(id);
          });
      });
    },

    onClick(e) {
      // 阻断冒泡，否则点击会命中下层操作栏按钮（如「读档」），把刚切好的层覆盖掉
      e.cancelBubble = true;
      const { mapId } = e.props || {};
      if (!mapId) {
        return;
      }
      const floors = this.visibleFloors();
      this.activeIndex = Math.max(0, floors.indexOf(mapId));
      this.confirm();
    },

    // 网格方向键导航：↑↓ 跨列翻行，←→ 横向移动，循环取模。
    moveSelection(delta, code) {
      const floors = this.visibleFloors();
      const total = floors.length;
      if (!total) {
        return;
      }
      let next = this.activeIndex;
      if (code === "ArrowUp") next -= columns;
      else if (code === "ArrowDown") next += columns;
      else if (code === "ArrowLeft") next -= 1;
      else if (code === "ArrowRight") next += 1;
      else next += delta;
      this.activeIndex = ((next % total) + total) % total;
    },

    // 空格/回车确认当前高亮楼层。
    confirm() {
      const floors = this.visibleFloors();
      const mapId = floors[this.activeIndex];
      if (!mapId) {
        return;
      }
      this.$event.emit(toggleEvent);
      this.$event.emit("gotoMap", { mapId, arriveStair: "down" });
    },

    onClose(e) {
      e.cancelBubble = true;
      this.$event.emit(toggleEvent);
    },

    // 面板内部点击不冒泡到遮罩
    onPanelClick(e) {
      if (e) {
        e.cancelBubble = true;
      }
      // 命中框可能落在面板外（见 isOutsidePanel 注释），按真实矩形兜底关闭
      if (isOutsidePanel(e, this.$config.screen, this.panelSize)) {
        this.$event.emit(toggleEvent);
      }
    },

    renderSection(y, text) {
      return (
        <view position={{ x: 0.5, y }} size={{ width: width - 1, height: 0.5 }} bgColor={PANEL.header}>
          <view
            text={text}
            position={{ x: 0.25, y: 0 }}
            size={{ width: width - 1.5, height: 0.5 }}
            style={{ font: SECTION_FONT, textAlign: "left", fillStyle: PANEL.gold }}
          />
        </view>
      );
    },

    render() {
      this.ensureFloorNames();
      const maps = this.$loader.getResource("maps") || {};
      const label = (id) =>
        this.floorNames[id] || getFloorName(id, maps[id]);
      const current = this.$state.mapId;
      // 「全图开放」列出全部层；正常模式只列到过的层（罗盘是「回到去过的地方」）。
      const floors = this.visibleFloors();
      // 面板高度跟着楼层数走：底部不再有「点面板外关闭」那一行，不留空白条。
      const rows = Math.max(1, Math.ceil(floors.length / columns));
      const panelHeight = gridY + rows * stepY - gap + 0.5;
      // 供 onPanelClick 复算面板矩形（见 isOutsidePanel）
      this.panelSize = { width, height: panelHeight };

      return (
        <view
          align="center"
          verticalAlign="middle"
          position={{
            x: this.$config.screen.width / 2,
            y: this.$config.screen.height / 2,
          }}
          size={{ width, height: panelHeight }}
          bgColor={PANEL.panel}
          border={PANEL_BORDER}
          onClick={this.onPanelClick}
        >
          <view position={{ x: 0, y: 0 }} size={{ width, height: 0.95 }} bgColor={PANEL.header}>
            <view
              text={title}
              position={{ x: 0, y: 0 }}
              size={{ width, height: 0.95 }}
              style={{ font: TITLE_FONT, fillStyle: PANEL.gold }}
            />
          </view>
          <view position={{ x: 0, y: 0.95 }} size={{ width, height: 0.04 }} bgColor={PANEL.divider} />
          {this.renderSection(1.12, isFreeAccess(this.$state) ? "全部楼层" : "已到过的楼层")}

          <Grid
            align="center"
            position={{ x: width / 2, y: gridY }}
            size={
              gridHeight
                ? { width: gridWidth, height: gridHeight }
                : { width: gridWidth }
            }
            columns={columns}
            data={floors}
            render={(item, { rowIndex, columnIndex }) => {
              const selected = item === floors[this.activeIndex];
              const active = item === current;
              return (
                <view
                  text={label(item)}
                  mapId={item}
                  position={{
                    x: startX + rowIndex * stepX,
                    y: columnIndex * stepY,
                  }}
                  size={{ height: itemHeight, width: itemWidth }}
                  bgColor={selected ? PANEL.goldBg : PANEL.offBg}
                  border={selected ? ACTIVE_BORDER : BUTTON_BORDER}
                  style={{ font: itemFont, fillStyle: selected ? PANEL.gold : PANEL.text, opacity: active ? 1 : 0.92 }}
                  onClick={this.onClick}
                />
              );
            }}
          />
        </view>
      );
    },
  };
}
