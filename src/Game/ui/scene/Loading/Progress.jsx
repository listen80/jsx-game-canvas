import { PANEL } from '@/ui/modal/theme'

// 加载进度条：金色填充 + 右端高光，纯图形表达进度（不在加载页画数字文字，
// 理由见 Loading/index.jsx）。条按格算，宽度/高度由 config.screen 居中，不写死像素。
export default {
  onCreate () {
    const { width } = this.$config.screen
    this.barW = 10
    this.barH = 0.26
    const barTop = 7.7

    this.bar = {
      position: { x: width / 2, y: barTop },
      size: { width: this.barW, height: this.barH },
      align: 'center',
      bgColor: 'rgba(255,255,255,0.06)',
      border: { width: 1, color: 'rgba(255,209,102,0.28)' },
    }

    // 填充没有 border，宽度从 0 长到 barW；1px 外框会吃掉一点，上限收 0.04，贴边时不盖金线。
    this.fill = {
      position: { x: 0, y: 0 },
      size: { width: 0, height: this.barH },
      bgColor: PANEL.gold,
    }

    this.head = {
      position: { x: 0, y: 0 },
      size: { width: 0.06, height: this.barH },
      bgColor: 'rgba(255,246,214,0.95)',
    }
  },

  value () {
    const { $loader } = this
    const rate = $loader.total ? $loader.loaded / $loader.total : 0
    return Math.max(0, Math.min(1, rate))
  },

  render () {
    const rate = this.value()
    const width = this.barW - 0.04
    this.fill.size.width = width * rate
    this.head.position.x = Math.max(0, width * rate - 0.06)

    return (
      <>
        <view {...this.bar}>
          <view {...this.fill}></view>
          {rate > 0.04 ? <view {...this.head}></view> : null}
        </view>
      </>
    )
  },
}
