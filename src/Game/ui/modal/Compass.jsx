import Grid from "@/components/Grid/Grid";
import { font25 } from "@/constant/font";

const width = 11;
const height = 11;

export default {
  onClick(e) {
    // 阻断冒泡，否则点击会命中下层操作栏按钮（如「读档」），把刚切好的层覆盖掉
    e.cancelBubble = true;
    const { text } = e.props || {};
    if (!text) {
      return;
    }
    this.$event.emit("toggleShowCompass");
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
          text="选择楼层"
          position={{ x: width / 2, y: 0.75 }}
          style={{ font: font25 }}
        />
        <Grid
          align="center"
          position={{ x: width / 2, y: 1.5 }}
          size={{ width: width }}
          columns={3}
          data={this.$state.save.floors}
          render={(item, { rowIndex, columnIndex }) => {
            return (
              <view
                text={item}
                position={{ x: 0.6 + rowIndex * 3, y: columnIndex * 0.9 }}
                size={{ height: 0.9, width: 2.6 }}
                border={{ width: 1, color: "white" }}
                onClick={this.onClick}
              />
            )
          }}
        />
      </view>
    );
  },
};
