import Grid from "@/components/Grid/Grid";
import { font25 } from "@/constant/font";

// 地图 JSON 按需加载，弹窗刚打开时可能还没拿到全部 name。
// 这里给出与 JSON 一致的中文兜底，避免先闪一屏 MT0/MT1 这样的英文 id。
function fallbackName(id) {
  if (id === "MT0") return "序章";
  if (id === "MT24") return "地下层";
  const match = /^MT(\d+)([esw])?$/.exec(id || "");
  if (!match) return id;
  const direction = { e: "东", s: "南", w: "西" }[match[2]];
  return `第${match[1]}层${direction ? `·${direction}` : ""}`;
}

// 楼层列表类弹窗（罗盘）的唯一差异只有标题、宽度、网格偏移和关闭事件，
// 统一由此工厂生成，避免多份副本各自漂移。
export function createFloorListModal({
  title,
  width,
  height = 11,
  titleY = 0.8,
  gridWidth = width - 1,
  gridHeight = height,
  gridY = 1.5,
  columns = 3,
  itemWidth = 3,
  itemHeight = 0.8,
  gap = 0.2,
  itemFont = "14px 楷体",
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
    },

    // 地图 JSON 按需加载；这里只补 name，不走 gotoMap，避免切层/播 BGM。
    // render 每帧都会调用，pendingFloors 防止同一层重复 fetch。
    ensureFloorNames() {
      const maps = this.$loader.getResource("maps") || {};
      (this.$state.save.floors || []).forEach((id) => {
        if (maps[id]) {
          this.floorNames[id] = maps[id].name || fallbackName(id);
          return;
        }
        if (this.floorNames[id] || this.pendingFloors.has(id)) return;
        this.pendingFloors.add(id);
        this.$loader
          .loadJSON(id)
          .then((map) => {
            this.floorNames[id] = map.name || fallbackName(id);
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
      this.$event.emit(toggleEvent);
      this.$event.emit("gotoMap", { mapId });
    },

    render() {
      this.ensureFloorNames();
      const maps = this.$loader.getResource("maps") || {};
      const label = (id) =>
        this.floorNames[id] || (maps[id] && maps[id].name) || fallbackName(id);

      return (
        <view
          align="center"
          verticalAlign="middle"
          position={{
            x: this.$config.screen.width / 2,
            y: this.$config.screen.height / 2,
          }}
          size={{ width, height }}
          bgColor="black"
          border={{ width: 2, color: "white" }}
        >
          <view
            text={title}
            position={{ x: width / 2, y: titleY }}
            style={{ font: font25 }}
          />
          <Grid
            align="center"
            position={{ x: width / 2, y: gridY }}
            size={
              gridHeight
                ? { width: gridWidth, height: gridHeight }
                : { width: gridWidth }
            }
            columns={columns}
            data={this.$state.save.floors}
            render={(item, { rowIndex, columnIndex }) => (
              <view
                text={label(item)}
                mapId={item}
                position={{
                  x: startX + rowIndex * stepX,
                  y: columnIndex * stepY,
                }}
                size={{ height: itemHeight, width: itemWidth }}
                border={{ width: 1, color: "white" }}
                style={{ font: itemFont }}
                onClick={this.onClick}
              />
            )}
          />
        </view>
      );
    },
  };
}
