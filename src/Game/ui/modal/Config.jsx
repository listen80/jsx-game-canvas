import Grid from "@/components/Grid/Grid";
import { font25 } from "@/constant/font";

const width = 10;
const height = 11;

export default {
  onClick(e) {
    // 阻断冒泡，避免误触下层地图/操作栏
    e.cancelBubble = true;
    const { text } = e.props || {};
    if (!text) {
      return;
    }
    this.$event.emit("toggleShowConfig");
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
          text="设置 · 楼层"
          position={{ x: width / 2, y: 0.8 }}
          style={{ font: font25 }}
        ></view>
        <Grid
          align="center"
          position={{ x: width / 2, y: 1.5 }}
          size={{ width: width - 1, height }}
          columns={3}
          data={this.$state.save.floors}
          render={(item, { rowIndex, columnIndex }) => {
            return (
              <view
                text={item}
                position={{ x: 0.2 + rowIndex * 3, y: columnIndex * 0.9 }}
                size={{ height: 0.9, width: 2.6 }}
                border={{ width: 1, color: "white" }}
                onClick={this.onClick}
              ></view>
            );
          }}
        ></Grid>
      </view>
    );
  },
};
