import { PANEL, SMALL_FONT } from "../modal/theme";

export default {
  onCreate () {
    this.attr = {
      style: {
        textAlign: 'right',
        textBaseline: 'top',
        font: SMALL_FONT,
        fillStyle: PANEL.muted,
      },
      position: {
        x: this.$config.screen.width,
      },
      text: '',
    }
  },
  getFps () {
    const timeStamp = performance.now()
    if (this.timeStamp) {
      this.attr.text = (1000 / (timeStamp - this.timeStamp)).toFixed() + 'fps'
    }
    this.timeStamp = timeStamp
  },
  render () {
    const settings = this.$state.save && this.$state.save.settings
    if (settings && settings.showFps === false) {
      return null
    }
    this.getFps()
    return (
      <view {...this.attr}></view>
    )
  },
}
