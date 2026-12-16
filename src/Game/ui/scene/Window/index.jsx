import StatusBar from '@/ui/scene/Window/components/StatusBar'
import OperationBar from '@/ui/scene/Window/components/OperationBar'
import BlueWall from '@/ui/scene/Window/components/BlueWall'
import Floor from '@/ui/scene/Window/components/Floor'

export default {
  name: 'window',
  onCreate () {
    this.wrapProps = {}
    // 静态背景单独一层并离屏缓存：整屏 pattern 不再每帧重绘。
    this.bgProps = {
      cacheKey: 'window-background',
    }
  },

  render () {
    // 横屏/桌面为 config 的 23×13；竖屏由 Render 给出加高后的设计格（地图居中、栏上下横排）。
    // 每帧实时取：旋转屏幕时 onCreate 不重跑，wrap/背景尺寸也要跟着切。
    const screen = this.$render.getScreenSize
      ? this.$render.getScreenSize()
      : this.$config.screen
    const size = { width: screen.width, height: screen.height }
    this.wrapProps.size = size
    this.bgProps.size = size
    return (
      <view {...this.wrapProps}>
        <view {...this.bgProps} />
        <BlueWall />
        <StatusBar />
        <OperationBar />
        <Floor key={this.$state.mapId} />
      </view>
    )
  },
}
