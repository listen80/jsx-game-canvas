import { baseStyle } from '../const/style'
import Draw from './Draw'
import Particles from './Particles'
import { getNodeOffset } from '../utils/layout'
import {
  isArray,
  isBoolean,
  isPrimitiveNode,
  isComponent,
  isElement,
  isUndefined,
} from '../utils/type'

// 离屏节点缓存的键数量上限，超了按插入顺序淘汰最老的
const MAX_NODE_CACHE = 160

export default class Render extends Draw {
  constructor (config, $loader) {
    super()
    this.config = config.screen
    this.$loader = $loader
    // 是否竖屏（手机正向握持、高大于宽）。每帧 render 时组件读这个标志选布局，
    // 横竖屏切换由 resize / orientationchange / matchMedia 监听触发重算。
    this.portrait = false
    // 粒子层 + 静态节点离屏缓存 + 可选光照（由 Game 每帧设置 light 源）。
    this.particles = new Particles()
    this.$nodeCache = new Map()
    this.$lightCache = null
    this.light = null
    this.$lastFrameTime = performance.now()
    this.initCanvas()
  }

  getImage (src) {
    const image = this.$loader.getResource('image')
    // Loader 现在按 Image/ / Sprite/ 前缀分桶保存；同时兼容 SaveSlots 直接
    // 注册进桶的裸 key（存档截图），按精确键 → Image → Sprite 的顺序查。
    return image[src] || image[`Image/${src}`] || image[`Sprite/${src}`]
  }

  initCanvas () {
    const { el } = this.config

    const canvas = document.createElement('canvas')
    this.canvas = canvas
    this.context = canvas.getContext('2d')

    const dom = document.querySelector(el || '#game') || document.body
    dom && dom.appendChild(this.canvas)

    // 全屏画布：后备缓冲按窗口的物理像素分配，游戏内部仍用「格 × pixelRatio」
    // 的设计坐标绘制，每帧靠 setTransform 等比缩放并居中。这样 SVG 图集以
    // 物理分辨率重绘（真正清晰），而所有绘制/命中逻辑无需改动。
    this.resizeCanvas()
    window.addEventListener('resize', () => this.resizeCanvas())
    window.addEventListener('orientationchange', () => this.resizeCanvas())
    if (window.matchMedia) {
      window.matchMedia('(orientation: portrait)').addEventListener('change', () => this.resizeCanvas())
    }
  }

  // 设计格（单位：格）。横屏/桌面沿用 config 的 23×13；竖屏加高到 19 格，
  // 给地图上下留出横排状态栏 / 操作栏的条带。
  getScreenSize () {
    if (this.portrait) {
      return { width: this.config.width || 23, height: 19 }
    }
    return { width: this.config.width || 23, height: this.config.height || 13 }
  }

  // 设计尺寸 = 格数 × pixelRatio（逻辑坐标系，横屏固定；竖屏高度随布局换一套）
  getDesignSize () {
    const { pixelRatio = 32 } = this.config
    const size = this.getScreenSize()
    return { width: size.width * pixelRatio, height: size.height * pixelRatio }
  }

  resizeCanvas () {
    const dpr = window.devicePixelRatio || 1
    // 竖屏 = 物理高大于宽。新模型不再用 CSS 把画布旋转 90°，缓冲直接按物理
    // 宽高分配，指针换算也不再交换/翻转轴。必须先更新方向标志，再算设计尺寸：
    // getDesignSize() 会读 portrait，否则 resize 当帧用的还是上一套设计格。
    this.portrait = window.innerHeight > window.innerWidth
    const design = this.getDesignSize()
    const bw = Math.max(1, Math.round(window.innerWidth * dpr))
    const bh = Math.max(1, Math.round(window.innerHeight * dpr))

    this.canvas.width = bw
    this.canvas.height = bh
    const scale = Math.min(bw / design.width, bh / design.height)
    this.viewport = {
      scale,
      offsetX: (bw - design.width * scale) / 2,
      offsetY: (bh - design.height * scale) / 2,
    }
    // 改 canvas.width/height 会重置 2d 上下文状态，必须重设基础样式。
    // 先清影子缓存再写基础样式：缓存与上下文状态保持一致。
    this.$styleCache && this.$styleCache.clear()
    this.mergeStyle(baseStyle)
    // 离屏节点缓存按 pixelRatio 生成，尺寸变化后丢弃重建。
    this.$nodeCache.clear()
    this.$lightCache = null
  }

  mergeStyle (style) {
    // 只写「值真的变了」的键：fillStyle/font 每次赋值都会触发解析，
    // 每帧对同一 style 对象重复 assign 是纯浪费（实测 mergeStyle 是热点）。
    // 用影子缓存比较，不读 context getter（getter 返回规范化值，误判为变化）。
    let cache = this.$styleCache
    if (!cache) {
      cache = this.$styleCache = new Map()
    }
    const context = this.context
    for (const key in style) {
      const value = style[key]
      if (cache.get(key) !== value) {
        cache.set(key, value)
        context[key] = value
      }
    }
  }

  drawNode (node, offsetX, offsetY, offsetParent) {
    // 标记 cacheKey 的静态节点只绘制一次到离屏 canvas，之后直接贴图。
    // key 里带上图片就绪状态：首帧图没到就缓存空图，图到后自动换缓存。
    if (node.props && node.props.cacheKey && this.drawCachedNode(node, offsetX, offsetY)) {
      return
    }
    const { context } = this
    // 只有会改写上下文状态的节点才需要 save/restore 配对：
    // mergeStyle 会改 globalAlpha/font/fillStyle，lineGradient 会改 fillStyle；
    // 贴图/纯文字不改状态，省掉每格一次的 save/restore（169 格 × 每帧，
    // 实测 context.save 自身就是上百毫秒的热点）。
    const stateful = !!(node.props && (node.props.style || node.props.lineGradient))
    if (!stateful) {
      this.paintNode(node, offsetX, offsetY, offsetParent)
      return
    }
    context.save()
    // 任一子节点绘制抛错都必须 restore：Engine 帧循环会吞掉异常继续下一帧，
    // 若 state 栈只压不弹，之后的 globalAlpha/font/fillStyle 会逐帧串色并无限增长。
    try {
      this.paintNode(node, offsetX, offsetY, offsetParent)
    } finally {
      context.restore()
      // restore 会回滚块内的样式赋值，影子缓存却仍记着「已写入」；
      // 不清空的话下一帧同款样式被误判为未变化而跳过赋值，实际画出来的
      // 是回滚后的旧状态（FPS 文字 textBaseline=top 因此失效，按 middle
      // 画在 y=0 只露出下半截）。清空让下一个样式块全量重写，每帧多几十
      // 次字符串赋值，可忽略。
      this.$styleCache && this.$styleCache.clear()
    }
  }

  paintNode (node, offsetX, offsetY, offsetParent) {
    const { children, props } = node
    if (props) {
      const {
        style,
        image,
        text,
        border,
        bgImage,
        bgColor,
        lineGradient,
      } = props

      if (style) {
        this.mergeStyle(style)
      }

      if (bgColor) {
        this.drawBackgroundColor(node, offsetX, offsetY)
      }

      if (bgImage) {
        this.drawBackgroundImage(node, offsetX, offsetY)
      }

      if (image) {
        this.drawImage(node, offsetX, offsetY)
      }

      // 布尔 text 同样不画：`text={cond && "…"}` 在 cond 为假时是 false，
      // 直接写进画布就是字面量「false」。
      if (text != null && !isBoolean(text)) {
        this.drawText(node, offsetX, offsetY, offsetParent)
      }

      if (border) {
        this.drawBorder(node, offsetX, offsetY)
      }

      if (lineGradient) {
        this.drawLineGradient(node, offsetX, offsetY)
      }
    }

    children.forEach((child) =>
      this.renderAnything(child, offsetX, offsetY, node),
    )

    // 粒子层挂在指定节点（地图容器）的子树里绘制：既跟随该容器的坐标偏移，
    // 又天然被排在它之后渲染的对话/弹窗/消息盖住。原来放在整棵树之后，
    // 开面板时金色粒子会浮在弹窗上面。
    if (props && props.particleLayer) {
      this.particles.draw(this.context, this.config.pixelRatio, offsetX, offsetY)
    }
    // 光照暗角同样挂在地图容器层：覆盖已画的地图与侧栏，但排在
    // 对话/弹窗/消息之前，弹窗不再被整体压暗。
    if (props && props.lightLayer) {
      this.drawLight(offsetX, offsetY)
    }
  }

  drawCachedNode (node, offsetX, offsetY) {
    const { cacheKey, size, bgImage } = node.props
    const { width = 0, height = 0 } = size || {}
    const pixelRatio = this.config.pixelRatio
    const imageReady = !bgImage || !!this.getImage(bgImage)
    const key = `${cacheKey}|${width}x${height}|${imageReady ? 1 : 0}`
    let entry = this.$nodeCache.get(key)
    if (!entry) {
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.ceil(width * pixelRatio))
      canvas.height = Math.max(1, Math.ceil(height * pixelRatio))
      const ctx = canvas.getContext('2d')
      Object.assign(ctx, baseStyle)
      const liveContext = this.context
      const liveStyleCache = this.$styleCache
      this.context = ctx
      // 离屏上下文状态独立，mergeStyle 影子缓存不能与主画布共用，
      // 否则离屏绘制会污染主画布的「已设置值」记录，导致主画布跳过必要赋值。
      this.$styleCache = new Map()
      try {
        ctx.save()
        this.paintNode(node, 0, 0, null)
        ctx.restore()
      } finally {
        this.context = liveContext
        this.$styleCache = liveStyleCache
      }
      entry = canvas
      this.$nodeCache.set(key, entry)
      // 缓存按「cacheKey|尺寸|图是否就绪」分键，楼层/场景切多了键会一直涨，
      // 每份都是一张离屏 canvas。超过上限就丢最早插入的（Map 保持插入顺序），
      // 误删的代价只是下一帧重画一次。
      if (this.$nodeCache.size > MAX_NODE_CACHE) {
        this.$nodeCache.delete(this.$nodeCache.keys().next().value)
      }
    }
    this.context.drawImage(entry, offsetX * pixelRatio, offsetY * pixelRatio)
    return true
  }

  renderAnything (createdNode, offsetX, offsetY, offsetParent) {
    // undefined null
    // string number
    // array
    // component
    // view node
    if (isUndefined(createdNode)) {
      return
    }
    // React 语义：布尔值不产生任何输出。条件渲染 `{cond && <view/>}` 在
    // cond 为 false 时子节点就是 false，若继续走 drawTextPrimitiv 会把
    // 字面量「false」画进画面（对话框最后一句、战斗提示都出现过）。
    if (isBoolean(createdNode)) {
      return
    }
    if (isElement(createdNode)) {
      // view node
      this.renderElementNode(createdNode, offsetX, offsetY, offsetParent)
      return
    }
    if (isPrimitiveNode(createdNode)) {
      this.drawTextPrimitiv(createdNode, offsetX, offsetY, offsetParent)
      return
    }
    if (isArray(createdNode)) {
      createdNode.forEach((child) =>
        this.renderAnything(child, offsetX, offsetY, offsetParent),
      )
      return
    }
    if (isComponent(createdNode)) {
      this.renderAnything(createdNode.$node, offsetX, offsetY, offsetParent)
    }
  }

  renderElementNode (node, offsetX, offsetY, offsetParent) {
    // 与 EventStream 共用偏移换算，杜绝渲染位置与命中区漂移
    const rect = getNodeOffset(node.props, offsetX, offsetY)
    this.drawNode(node, rect.x, rect.y, offsetParent)
  }

  // offsetX/offsetY 由承载它的地图容器传入（格），light.x/y 是地图格坐标。
  drawLight (offsetX = 0, offsetY = 0) {
    if (!this.light || this.light.enabled === false) {
      return
    }
    const pixelRatio = this.config.pixelRatio
    const light = this.light
    const cx = (offsetX + light.x + 0.5) * pixelRatio
    const cy = (offsetY + light.y + 0.5) * pixelRatio
    const radius = (light.radius || 4) * pixelRatio
    const darkness = light.darkness == null ? 0.5 : light.darkness
    // 光照源/半径/暗角/容器偏移不变时复用渐变：每帧 createRadialGradient 与
    // rgba 字符串拼接是纯浪费，勇士静止时光照参数一帧都没变。渐变中心在构造时
    // 固化，容器偏移也必须进缓存 key，避免地图平移后复用到旧中心。
    const cache = this.$lightCache
    if (
      !cache ||
      cache.ox !== offsetX ||
      cache.oy !== offsetY ||
      cache.x !== light.x ||
      cache.y !== light.y ||
      cache.radius !== light.radius ||
      cache.darkness !== darkness
    ) {
      const gradient = this.context.createRadialGradient(cx, cy, radius * 0.15, cx, cy, radius)
      gradient.addColorStop(0, 'rgba(0,0,0,0)')
      gradient.addColorStop(1, `rgba(0,0,0,${darkness})`)
      this.$lightCache = { ox: offsetX, oy: offsetY, x: light.x, y: light.y, radius: light.radius, darkness, gradient }
    }
    // 自带 save/restore：fillStyle 是状态改写，容器节点可能不再包 save/restore
    // （无 style 的节点走快路径），必须自己恢复，否则渐变会泄漏给后续兄弟层文字。
    this.context.save()
    try {
      this.context.fillStyle = this.$lightCache.gradient
      // 用设计尺寸而非 canvas.width（物理像素），否则在 setTransform 下会被二次放大。
      const design = this.getDesignSize()
      this.context.fillRect(0, 0, design.width, design.height)
    } finally {
      this.context.restore()
    }
  }

  render (createdNode) {
    const now = performance.now()
    const delta = now - this.$lastFrameTime
    this.$lastFrameTime = now
    this.particles.update(delta)
    // 清屏必须在单位变换下做，覆盖整个后备缓冲（含留黑边区域）。
    this.context.setTransform(1, 0, 0, 1, 0, 0)
    this.clearRect()
    // 之后所有绘制都按「设计坐标 × scale + offset」映射：游戏内部仍是
    // 23×13 格、pixelRatio=32 的坐标系，不用关心窗口实际多大。
    const { scale, offsetX, offsetY } = this.viewport
    this.context.setTransform(scale, 0, 0, scale, offsetX, offsetY)
    this.renderAnything(createdNode, 0, 0, null)
  }
}
