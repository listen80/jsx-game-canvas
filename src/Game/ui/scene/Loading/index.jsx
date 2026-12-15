import Progress from '@/ui/scene/Loading/Progress'

// 加载页只画纯图形（底色、边框、进度条、呼吸光点），不画任何文字。
// 主字体随资源批次异步就绪；若在这里先画文字，字体换上后字宽/字重变化会
// 引起整行跳动。带文字的标题页要等资源批次读完才出现。
const DOT_COUNT = 3

export default {
  onCreate () {
    // 主字体/资源加载期间画布还没开帧，index.html 里那层启动转圈顶住黑屏；
    // 进到加载页即说明首帧就要画出来，收掉遮罩。
    if (typeof document !== 'undefined') {
      const boot = document.getElementById('boot')
      if (boot && boot.parentNode) {
        boot.parentNode.removeChild(boot)
      }
    }

    const { width, height } = this.$config.screen
    this.w = width
    this.h = height
    this.dots = Array.from({ length: DOT_COUNT }, () => ({
      size: { width: 0.28, height: 0.28 },
    }))
  },

  // 三点呼吸：相位错开，像塔底的一点火光在等。光点用纯色小方块，不依赖字形。
  renderBreath () {
    const phase = Math.floor(Date.now() / 420) % DOT_COUNT
    const alpha = [0.25, 0.55, 0.9]
    const centerX = this.w / 2
    return this.dots.map((dot, index) => ({
      ...dot,
      position: { x: centerX - 0.42 + index * 0.42, y: 6.58 },
      bgColor: `rgba(255,209,102,${alpha[(index + phase) % DOT_COUNT]})`,
    }))
  },

  render () {
    const { w, h } = this
    return (
      <>
        {/* 纯深色底：最早几帧用底色兜住，不依赖石墙背景图 */}
        <view size={{ width: w, height: h }} bgColor="#04060a"></view>
        <view size={{ width: w, height: h }} bgColor="rgba(4,6,10,0.84)"></view>
        <view
          position={{ x: 0, y: 0 }}
          size={{ width: w, height: 3.2 }}
          bgColor="rgba(0,0,0,0.55)"
        ></view>
        <view
          position={{ x: 0, y: h - 2.6 }}
          size={{ width: w, height: 2.6 }}
          bgColor="rgba(0,0,0,0.45)"
        ></view>
        <view
          position={{ x: 1.0, y: 0.45 }}
          size={{ width: w - 2, height: h - 0.9 }}
          border={{ width: 1, color: 'rgba(255,209,102,0.22)' }}
        ></view>
        {this.renderBreath().map((dot, index) => (
          <view key={index} {...dot}></view>
        ))}
        <Progress />
      </>
    )
  },
}
