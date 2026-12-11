const VERTICAL_WALLS = [0, 5, 17, 22];

export default {
  onCreate() {
    // 边框背景图名统一从资源配置（config.resource.images）读取，组件内不写死路径。
    const images = this.$config.resource.images || [];
    this.wallBg = images.find((name) => name.endsWith("blueWall")) || null;
  },

  render() {
    const { wallBg } = this;
    return (
      <>
        <view
          size={{ width: this.$config.screen.width, height: 1 }}
          bgImage={wallBg}
        ></view>
        <view
          position={{ y: this.$config.screen.height - 1 }}
          size={{ width: this.$config.screen.width, height: 1 }}
          bgImage={wallBg}
        ></view>
        {VERTICAL_WALLS.map((vx) => (
          <view
            key={vx}
            position={{ x: vx, y: 1 }}
            size={{ width: 1, height: this.$config.screen.height - 2 }}
            bgImage={wallBg}
          ></view>
        ))}
      </>
    );
  },
};
