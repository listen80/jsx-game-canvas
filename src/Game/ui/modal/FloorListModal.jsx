import Grid from "@/components/Grid/Grid";
import { font25 } from "@/constant/font";

// 楼层列表类弹窗（罗盘 / 设置 / 统计）的唯一差异只有标题、宽度、
// 网格偏移和关闭事件，结构完全一致，统一由此工厂生成，避免三份副本各自漂移。
export function createFloorListModal({
  title,
  width,
  height = 11,
  titleY = 0.8,
  gridWidth = width - 1,
  gridHeight = height,
  itemX = 0.2,
  toggleEvent,
}) {
  return {
    onClick(e) {
      // 阻断冒泡，否则点击会命中下层操作栏按钮（如「读档」），把刚切好的层覆盖掉
      e.cancelBubble = true;
      const { text } = e.props || {};
      if (!text) {
        return;
      }
      this.$event.emit(toggleEvent);
      this.$event.emit("gotoMap", { mapId: text });
    },

    render() {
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
            position={{ x: width / 2, y: 1.5 }}
            size={
              gridHeight
                ? { width: gridWidth, height: gridHeight }
                : { width: gridWidth }
            }
            columns={3}
            data={this.$state.save.floors}
            render={(item, { rowIndex, columnIndex }) => (
              <view
                text={item}
                position={{ x: itemX + rowIndex * 3, y: columnIndex * 0.9 }}
                size={{ height: 0.9, width: 2.6 }}
                border={{ width: 1, color: "white" }}
                onClick={this.onClick}
              />
            )}
          />
        </view>
      );
    },
  };
}
