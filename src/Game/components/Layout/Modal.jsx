import { PANEL } from '@/ui/modal/theme'

export default {
  onCreate () {
    const screen = this.$render.getScreenSize
      ? this.$render.getScreenSize()
      : this.$config.screen
    const { width, height } = screen
    const props = this.props
    this.wrapProps = {
      size: { width, height },
      bgColor: PANEL.overlay,
      onClick (e) {
        // 遮罩吞掉点击，不透传到下层地图/操作栏；点遮罩关闭弹窗
        e.cancelBubble = true;
        (props.onClose || props.onClick)?.()
      },
    }
    // 原先这里会在画布左上角画一个没有点击处理的装饰 X，压在 HUD 上且各弹窗
    // 都已有底部「返回」，统一去掉；hideClose 仅保留兼容旧调用。
  },
  render () {
    if (this.props.show) {
      return <view {...this.wrapProps}>{this.children}</view>
    }
  },
}
