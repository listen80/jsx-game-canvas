const VERTICAL_WALLS = [0, 5, 17, 22]

export default {
  onCreate () {
    // 边框背景图名统一从资源配置（config.resource.images）读取，组件内不写死路径。
    const images = this.$config.resource.images || []
    this.wallBg = images.find((name) => name.endsWith('blueWall')) || null
  },

  render () {
    const { wallBg } = this
    const screen = this.$render.getScreenSize
      ? this.$render.getScreenSize()
      : this.$config.screen
    const { width, height } = screen
    return (
      <>
        <view
          size={{ width, height: 1 }}
          bgImage={wallBg}
        ></view>
        <view
          position={{ y: height - 1 }}
          size={{ width, height: 1 }}
          bgImage={wallBg}
        ></view>
        {VERTICAL_WALLS.map((vx) => (
          <view
            key={vx}
            position={{ x: vx, y: 1 }}
            size={{ width: 1, height: height - 2 }}
            bgImage={wallBg}
          ></view>
        ))}
      </>
    )
  },
}
