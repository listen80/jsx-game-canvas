import StatusBar from "./components/StatusBar";
import OperationBar from "./components/OperationBar";
import BlueWall from "./components/BlueWall";
import Floor from './components/Floor';

export default {
  name: "window",
  onCreate() {
    this.wrapProps = {
      bgImage: "Background/ground.png",
      size: {
        width: this.$config.screen.width,
        height: this.$config.screen.height,
      },
    };
  },

  render() {
    return (
      <view {...this.wrapProps}>
        <BlueWall />
        <StatusBar />
        <OperationBar />
        <Floor key={this.$state.mapId} />
      </view>
    );
  },
};
