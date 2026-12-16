import { PANEL, ACTIVE_BORDER, SECTION_FONT, BUTTON_FONT } from '@/ui/modal/theme'

const FADE_MS = 180

export default {
  onCreate () {
    const { text, buttonText, allowSkip, speed } = this.$state.map

    this.textArr = text.split('\n')

    // 结局场景（事件链是 gotoTitle）：用于按钮文案兜底。
    const events = Array.isArray(this.$state.map && this.$state.map.events)
      ? this.$state.map.events
      : []
    this.isEnding = events.some((e) => e.type === 'gotoTitle')

    // 默认滚动文本必须自然滚到底，满屏点击不能直达结尾；只有地图 JSON 显式
    // 配 `allowSkip: true` 才允许点击跳尾。
    this.allowSkip = allowSkip === true

    const screen = this.$render.getScreenSize
      ? this.$render.getScreenSize()
      : this.$config.screen
    const screenWidth = screen.width
    const screenHeight = screen.height

    this.screenWidth = screenWidth
    this.screenHeight = screenHeight
    // render() 每帧调用一次，这个值就是「每帧滚动多少格」。
    // 地图 JSON 可配 speed 倍率（如 MT_START 配 2 倍速），缺省 1 保持原速。
    const speedFactor = Number(speed) > 0 ? Number(speed) : 1
    this.scrollSpeed = 0.005 * speedFactor
    this.lineHeight = 1.5

    // 按钮文案由地图 JSON 的 buttonText 配置；缺省时按序章 / 结局兜底。
    this.buttonText =
      buttonText || (this.isEnding ? '确 认' : '点击继续')

    // 按钮是与滚动文本平级的兄弟节点，固定在屏幕底部，不随文本上滚。
    this.btnW = 5
    this.btnH = 0.8
    this.btnY = screenHeight - 1.3

    // 滚动文本整屏宽、逐行居中：每行单独给 width=整屏宽，textAlign 才有
    // 可居中的参照（engine 的居中按 size.width 折算半宽）。
    this.scrollText = {
      position: {
        x: 0,
        y: screenHeight,
      },
    }
    this.lineStyle = {
      font: SECTION_FONT,
      textAlign: 'center',
      textBaseline: 'top',
      fillStyle: PANEL.text,
    }

    this.max = this.textArr.length * this.lineHeight
    this.ready = false
    this.btnStart = null
  },

  // 地图的 events 是明确的场景出口：MT_END 配了 gotoTitle，MT_START 配了
  // loadMap→MT1。旧实现无条件 startGame，会重置整局存档（通关后点继续
  // 直接从头再来），也让剧情出口完全失效。这里按事件链顺序分发。
  onClick () {
    // 出口事件链只触发一次：连点「点击继续」会重复走 loadMap/gotoTitle，
    // 造成重复换层或通关后又被拉回标题。场景只展示一次，触发后即上锁。
    if (this.fired) {
      return
    }
    this.fired = true
    const events = this.$state.map && this.$state.map.events
    if (!Array.isArray(events) || !events.length) {
      // 没有声明出口时回标题是安全兜底，绝不擅自清空存档
      this.$event.emit('gotoTitle')
      return
    }
    this.runEvents(0, events)
  },

  runEvents (i, events) {
    const e = events[i]
    if (!e) {
      return
    }
    const next = () => this.runEvents(i + 1, events)
    const { type, data } = e
    if (type === 'battle' || type === 'enemy' || type === 'talk') {
      // 异步事件：续接交给 handler 完成后回调。
      // 过场对白不挂在地图块上，先清掉上一次地图对话留下的触发者，
      // 否则影片里的对白会顶着上一层某个 NPC 的头像。
      if (type === 'talk') {
        this.$state.talkSource = null
      }
      this.$event.emit(type, data, next)
      return
    }
    if (type === 'loadMap' || type === 'gotoMap') {
      // 切场景会销毁本组件，next 无意义；loadMap handler 内部转 gotoMap
      this.$event.emit(type, data)
      return
    }
    if (type === 'playSound') {
      this.$event.emit('playSound', e)
    } else {
      this.$event.emit(type, data)
    }
    next()
  },

  // 滚动中的点击 = 直接跳到结尾（长文本不必干等）。默认关闭：只有地图配了
  // allowSkip 才允许；未配置时必须自然滚到底。
  skipScroll () {
    if (this.ready || !this.allowSkip) {
      return
    }
    this.scrollText.position.y = this.targetY()
    this.ready = true
  },

  // 滚到底的停点：文本底部与底部按钮区之间留一条空隙，最后一行不被按钮压住。
  targetY () {
    return this.screenHeight - 2.2 - this.max
  },

  // 按钮淡入补间：ready 之后 180ms 内由透明缓入到全亮。
  buttonAlpha () {
    if (!this.ready) {
      return 0
    }
    if (!this.btnStart) {
      this.btnStart = performance.now()
    }
    const p = Math.min(1, (performance.now() - this.btnStart) / FADE_MS)
    return 1 - (1 - p) * (1 - p)
  },

  renderContinue () {
    // 未滚到底前不渲染按钮：既不显示，也不占命中区，避免误触出口事件。
    if (!this.ready) {
      return null
    }
    const alpha = this.buttonAlpha()
    return (
      <view
        text={this.buttonText}
        position={{ x: this.screenWidth / 2, y: this.btnY }}
        size={{ width: this.btnW, height: this.btnH }}
        align="center"
        verticalAlign="middle"
        bgColor={PANEL.goldBg}
        border={ACTIVE_BORDER}
        style={{
          font: BUTTON_FONT,
          textAlign: 'center',
          fillStyle: PANEL.gold,
          globalAlpha: alpha,
        }}
        onClick={this.onClick}
      />
    )
  },

  renderScrollText () {
    const { lineHeight } = this
    // 文字节点自身没有 size，点不中；外面套一层满屏透明 view 承载「点击跳过」。
    // 只有配了 allowSkip 才绑跳尾动作，否则满屏点按不做任何事。滚动文本与按钮是平级兄弟。
    return (
      <view
        position={{ x: 0, y: 0 }}
        size={{ width: this.screenWidth, height: this.screenHeight }}
        onClick={this.allowSkip ? this.skipScroll : undefined}
      >
        <view {...this.scrollText}>
          {this.textArr.map((text, index) => (
            <view
              position={{ x: 0, y: index * lineHeight }}
              size={{ width: this.screenWidth, height: lineHeight }}
              text={text}
              style={this.lineStyle}
            ></view>
          ))}
        </view>
        {this.renderContinue()}
      </view>
    )
  },

  render () {
    const scrollTextStyle = this.scrollText.position
    const target = this.targetY()

    if (scrollTextStyle.y > target) {
      scrollTextStyle.y -= this.scrollSpeed
    } else {
      scrollTextStyle.y = target
      this.ready = true
    }

    return this.renderScrollText()
  },
}
