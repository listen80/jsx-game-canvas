import StatusBar from "@/ui/scene/Window/components/StatusBar";
import OperationBar from "@/ui/scene/Window/components/OperationBar";
import BlueWall from "@/ui/scene/Window/components/BlueWall";
import Floor from "@/ui/scene/Window/components/Floor";

export default {
  name: "window",
  onCreate() {
    const size = {
      width: this.$config.screen.width,
      height: this.$config.screen.height,
    };
    this.wrapProps = { size };
    // 静态背景单独一层并离屏缓存：整屏 pattern 不再每帧重绘。
    this.bgProps = {
      bgImage: "Background/ground",
      size,
      cacheKey: "window-background",
    };
  },

  render() {
    return (
      <view {...this.wrapProps}>
        <view {...this.bgProps} />
        <BlueWall />
        <StatusBar />
        <OperationBar />
        <Floor key={this.$state.mapId} />
      </view>
    );
  },
};
