import StatusBar from "./components/StatusBar";
import OperationBar from "./components/OperationBar";
import BlueWall from "./components/BlueWall";
import Floor from './components/Floor';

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
      bgImage: "Background/ground.png",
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
