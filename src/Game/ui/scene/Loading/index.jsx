import Progress from '@/ui/scene/Loading/Progress'

// 加载页只画纯图形，不画任何文字/字形：主字体随资源批次异步就绪，若在这里先画
// 文字，字体换上后字宽/字重变化会引起整行跳动；带文字的界面要等批次读完才出现。
// 视觉参考：Canvas Engine 分段环、GalaxySpinner 轨道环、jQuery-canvasspinner 辐条——
// 双层反向旋转的金色符文环 + 呼吸核心 + 缓慢上升的余烬 + 金色进度条。

const OUTER_SPARKS = 10
const INNER_SPARKS = 6
const RING_CENTER_Y = 5.25
const EMIT_INTERVAL_MS = 120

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
    this.lastEmit = 0
  },

  onDestroy () {
    // 离开加载页清掉余烬：粒子坐标属于本页，带到标题/地图层会凭空闪一下。
    if (this.$render && this.$render.particles) {
      this.$render.particles.clear()
    }
  },

  // 每帧补一颗缓慢上升的余烬：节流到 ~120ms 一颗，避免粒子池爆满。
  emitEmbers () {
    const particles = this.$render && this.$render.particles
    if (!particles) {
      return
    }
    const now = Date.now()
    if (now - this.lastEmit < EMIT_INTERVAL_MS) {
      return
    }
    this.lastEmit = now
    const x = 1 + Math.random() * (this.w - 2)
    particles.emit(x, this.h - 0.4, {
      count: 1,
      color: Math.random() > 0.5 ? '#ffd166' : '#ff9e57',
      speed: 0.35,
      life: 1500,
      size: 0.1,
      gravity: -0.18,
    })
  },

  // 一圈符文火星：angle 随时间旋转，亮度沿环错开（迎光角最亮，背侧半透明）。
  ringSparks (count, radius, reverse, t) {
    const cx = this.w / 2
    const cy = RING_CENTER_Y
    const dir = reverse ? -1 : 1
    return Array.from({ length: count }, (_, i) => {
      const angle = (Math.PI * 2 * i) / count + dir * t * 0.0011
      const x = cx + Math.cos(angle) * radius
      const y = cy + Math.sin(angle) * radius
      const pulse = 0.35 + 0.65 * Math.max(0, Math.sin(angle + t * 0.002))
      return {
        position: { x: x - 0.09, y: y - 0.09 },
        size: { width: 0.18, height: 0.18 },
        bgColor: `rgba(255,209,102,${pulse.toFixed(3)})`,
      }
    })
  },

  render () {
    this.emitEmbers()
    const { w, h } = this
    const t = Date.now()
    const cx = w / 2
    const corePulse = 0.55 + 0.45 * Math.sin(t * 0.004)
    const outer = this.ringSparks(OUTER_SPARKS, 1.85, false, t)
    const inner = this.ringSparks(INNER_SPARKS, 1.05, true, t)

    // 四角压角：每条由一横一竖两段细金条组成，比整圈边框更像古籍书页的包角。
    const corner = 0.9
    const thick = 0.06
    const edges = [
      { x: 1.0, y: 0.45, fx: 1.0, fy: 0.45 },
      { x: w - 1.0, y: 0.45, fx: w - 1.0 - corner, fy: 0.45 },
      { x: 1.0, y: h - 0.45, fx: 1.0, fy: h - 0.45 - corner },
      { x: w - 1.0, y: h - 0.45, fx: w - 1.0 - corner, fy: h - 0.45 - corner },
    ]

    return (
      <>
        {/* 纯深色底：最早几帧用底色兜住，不依赖石墙背景图 */}
        <view size={{ width: w, height: h }} bgColor="#04060a"></view>
        <view size={{ width: w, height: h }} bgColor="rgba(4,6,10,0.78)"></view>

        {/* 余烬粒子层：铺满整屏，随地图层一起被后渲染的弹窗/对话遮挡 */}
        <view size={{ width: w, height: h }} particleLayer></view>

        {edges.map((c, index) => (
          <view key={`corner-${index}`}>
            <view
              position={{ x: c.fx, y: c.y }}
              size={{ width: corner, height: thick }}
              bgColor="rgba(255,209,102,0.5)"
            ></view>
            <view
              position={{ x: c.x, y: c.fy }}
              size={{ width: thick, height: corner }}
              bgColor="rgba(255,209,102,0.5)"
            ></view>
          </view>
        ))}

        {/* 外层顺时针符文环 */}
        {outer.map((spark, index) => (
          <view key={`outer-${index}`} {...spark}></view>
        ))}
        {/* 内层逆时针符文环 */}
        {inner.map((spark, index) => (
          <view key={`inner-${index}`} {...spark}></view>
        ))}

        {/* 呼吸核心：三层半透光环 + 中心亮块，随时间明暗起伏 */}
        <view
          position={{ x: cx - 0.55, y: RING_CENTER_Y - 0.55 }}
          size={{ width: 1.1, height: 1.1 }}
          bgColor={`rgba(255,209,102,${(0.1 * corePulse).toFixed(3)})`}
        ></view>
        <view
          position={{ x: cx - 0.32, y: RING_CENTER_Y - 0.32 }}
          size={{ width: 0.64, height: 0.64 }}
          bgColor={`rgba(255,209,102,${(0.28 * corePulse).toFixed(3)})`}
        ></view>
        <view
          position={{ x: cx - 0.14, y: RING_CENTER_Y - 0.14 }}
          size={{ width: 0.28, height: 0.28 }}
          bgColor={`rgba(255,240,200,${corePulse.toFixed(3)})`}
        ></view>

        <Progress />
      </>
    )
  },
}
