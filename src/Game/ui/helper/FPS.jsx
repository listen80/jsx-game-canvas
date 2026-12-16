import { PANEL, SMALL_FONT } from '@/ui/modal/theme'

export default {
  onCreate () {
    const screen = this.$render.getScreenSize
      ? this.$render.getScreenSize()
      : this.$config.screen
    this.attr = {
      style: {
        textAlign: 'right',
        textBaseline: 'top',
        font: SMALL_FONT,
        fillStyle: PANEL.muted,
      },
      position: {
        x: screen.width,
      },
      text: '',
    }
  },
  getFps () {
    const timeStamp = performance.now()
    if (this.timeStamp) {
      const delta = timeStamp - this.timeStamp
      // 单帧间隔抖动大（16ms→62fps、17ms→58fps 逐帧跳），且极小分母会
      // 算出 Infinity。用滑动平均平滑，约半秒才更新一次读数，稳定易读。
      if (delta > 0) {
        this.avgDelta = this.avgDelta ? this.avgDelta * 0.9 + delta * 0.1 : delta
        this.sampleCount = (this.sampleCount || 0) + 1
        if (this.sampleCount % 30 === 0 && this.avgDelta > 0) {
          this.attr.text = (1000 / this.avgDelta).toFixed() + 'fps'
        }
      }
    }
    this.timeStamp = timeStamp
  },
  render () {
    const settings = this.$state.save && this.$state.save.settings
    // 默认不显示：必须是玩家在设置里明确打开（showFps === true）才画
    if (!settings || settings.showFps !== true) {
      return null
    }
    this.getFps()
    return (
      <view {...this.attr}></view>
    )
  },
}
