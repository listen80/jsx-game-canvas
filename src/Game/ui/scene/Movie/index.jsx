import { PANEL, BUTTON_FONT, MOVIE_FONT, ACTIVE_BORDER } from '@/ui/modal/theme'

const DEFAULT_DURATION = 2600

// 拼接视频地址：支持绝对 URL，否则按 videoBase 目录 + 文件名组合。
function joinUrl (base, name) {
  if (!name) {
    return ''
  }
  if (/^https?:\/\//.test(name)) {
    return name
  }
  const b = (base || '').replace(/\/+$/, '')
  return b ? `${b}/${name}` : name
}

// 数据驱动的过场场景：
// - 视频模式：地图 JSON 配 `video`（文件名）+ `videoBase`（目录，默认 Movies），
//   自动播放，播完点击画面跳到 nextMapId；
// - 帧模式（兜底）：`movie` 数组逐帧配 image / text / duration，点击推进。
export default {
  onCreate () {
    const map = this.$state.map || {}
    this.nextMapId = map.nextMapId || 'MT0'
    this.fired = false
    this.finished = false
    // 播完后出现的入口按钮文案，地图 JSON 可覆盖，缺省「开始游戏」。
    this.buttonText = map.buttonText || '开始游戏'

    // 视频模式：地图配 video 文件名 + videoBase 目录。
    this.videoName = map.video || ''
    this.videoBase = map.videoBase || 'Movies'
    this.videoEl = null

    if (this.videoName) {
      this.setupVideo()
      return
    }

    // 帧模式（原有兜底）
    this.frames = Array.isArray(map.movie)
      ? map.movie.map((frame) =>
        typeof frame === 'string' ? { text: frame } : frame || {},
      )
      : []
    this.nextMapId = map.nextMapId || 'MT0'
    this.index = 0
    this.startedAt = Date.now()
    this.empty = this.frames.length === 0
  },

  setupVideo () {
    const container =
      (this.$render && this.$render.canvas && this.$render.canvas.parentNode) ||
      document.body
    const video = document.createElement('video')
    video.src = joinUrl(this.videoBase, this.videoName)
    video.playsInline = true
    video.preload = 'auto'
    video.controls = false
    video.style.position = 'absolute'
    video.style.inset = '0'
    video.style.width = '100%'
    video.style.height = '100%'
    video.style.objectFit = 'contain'
    video.style.background = '#000'
    video.style.zIndex = '5'
    video.addEventListener('ended', this.onVideoEnded)
    video.addEventListener('error', this.onVideoError)
    video.addEventListener('click', this.onVideoTap)
    this.videoEl = video
    container.appendChild(video)
    const p = video.play()
    if (p && p.catch) {
      p.catch(() => {
        // 自动播放被浏览器拦截时静默：不抛异常打断帧循环，留在首帧等待点击兜底。
      })
    }
  },

  onVideoEnded () {
    this.finished = true
    if (!this.videoEl) {
      return
    }
    // 播完不停在视频队里当「一面黑墙」，也不隐藏：视频保留显示，画面停在最后一帧。
    // 想让画布上的按钮浮在最后一帧之上，只能把层级反过来：视频压到画布下面
    // （DOM 顺序调整，不依赖 z-index），画布本身每帧只 clearRect、是透明的，
    // 透明处露出视频末帧，按钮画在画布上就自然叠在画面上。
    this.videoEl.pause()
    // ended 时 currentTime 正好等于 duration，个别浏览器在这个点位显示黑帧；
    // 回退一小步再停，画面稳定停在末尾那一格。
    const duration = this.videoEl.duration
    if (Number.isFinite(duration) && duration > 0) {
      this.videoEl.currentTime = Math.max(0, duration - 0.04)
    }
    const canvas = this.$render && this.$render.canvas
    // setupVideo 把 video 抬到 z-index 5，是为了播放时盖住画布。
    // 播完后要让按钮浮在这一帧上，就得反过来：video 降到 0（仍在容器背景之上，
    // 不会像负值那样被容器背景吃掉），把画布提成定位元素给 1，画布在上、
    // 透明处露出视频末帧，按钮就是压在画面上的那一层。
    this.videoEl.style.zIndex = '0'
    if (canvas) {
      canvas.style.position = 'relative'
      canvas.style.zIndex = '1'
    }
    if (canvas && canvas.parentNode && canvas.parentNode === this.videoEl.parentNode) {
      canvas.parentNode.insertBefore(this.videoEl, canvas)
    }
  },

  onVideoError () {
    // 视频尚在生成 / 加载失败：不卡死，标记为可离开，走点击兜底出口。
    this.videoError = true
    this.finished = true
  },

  onVideoTap () {
    this.leave()
  },

  leave () {
    if (this.fired) {
      return
    }
    // 视频播完（或出错兜底）才允许离开；播放中点击不跳转。
    if (!this.finished) {
      return
    }
    this.fired = true
    this.$event.emit('gotoMap', { mapId: this.nextMapId })
  },

  onDestroy () {
    // 画布的定位/层级是播完后临时提上去的，离开这个场景要还原，
    // 否则后续场景的 canvas 仍带着 relative + z-index:1。
    const canvas = this.$render && this.$render.canvas
    if (canvas) {
      canvas.style.position = ''
      canvas.style.zIndex = ''
    }
    if (this.videoEl) {
      const video = this.videoEl
      video.pause()
      video.removeEventListener('ended', this.onVideoEnded)
      video.removeEventListener('error', this.onVideoError)
      video.removeEventListener('click', this.onVideoTap)
      if (video.parentNode) {
        video.parentNode.removeChild(video)
      }
      this.videoEl = null
    }
  },

  // ---- 帧模式（原有逻辑，视频未配置时兜底） ----

  currentDuration () {
    const frame = this.frames[this.index] || {}
    return frame.duration > 0 ? frame.duration : DEFAULT_DURATION
  },

  next () {
    if (this.finished) {
      return
    }
    this.index += 1
    if (this.index >= this.frames.length) {
      this.finished = true
      this.$event.emit('gotoMap', { mapId: this.nextMapId })
      return
    }
    this.startedAt = Date.now()
  },

  tick () {
    if (this.finished) {
      return
    }
    if (Date.now() - this.startedAt >= this.currentDuration()) {
      this.next()
    }
  },

  onClick (e) {
    e.cancelBubble = true
    this.next()
  },

  renderLines (text) {
    return String(text || '')
      .split('\n')
      .map((line, index) => (
        <view
          text={line}
          position={{ x: 0, y: index * 1.3 }}
          style={{ font: MOVIE_FONT, textAlign: 'center', fillStyle: PANEL.text }}
        />
      ))
  },

  renderEmpty () {
    const screen = this.$render.getScreenSize
      ? this.$render.getScreenSize()
      : this.$config.screen
    return (
      <view
        position={{ x: 0, y: 0 }}
        size={{ width: screen.width, height: screen.height }}
        bgColor={PANEL.panel}
        onClick={(e) => {
          e.cancelBubble = true
          this.$event.emit('gotoMap', { mapId: this.nextMapId })
        }}
      >
        <view
          align="center"
          verticalAlign="middle"
          position={{ x: screen.width / 2, y: screen.height / 2 }}
          text="点击继续"
          style={{ font: BUTTON_FONT, fillStyle: PANEL.gold }}
        />
      </view>
    )
  },

  renderVideo () {
    const screen = this.$render.getScreenSize
      ? this.$render.getScreenSize()
      : this.$config.screen
    const btnW = 5
    const btnH = 0.8
    const btnY = screen.height - 1.3
    return (
      <view
        position={{ x: 0, y: 0 }}
        size={{ width: screen.width, height: screen.height }}
        // 播放期间这层底色被视频盖住，看不见；播完后视频沉到画布下面，
        // 画布必须保持透明，才能让停留的最后一帧透出来，按钮才浮在画面上。
        bgColor={this.finished ? undefined : PANEL.panel}
        onClick={this.leave}
      >
        {this.finished && (
          <view
            text={this.buttonText}
            position={{ x: screen.width / 2, y: btnY }}
            size={{ width: btnW, height: btnH }}
            align="center"
            verticalAlign="middle"
            bgColor={PANEL.goldBg}
            border={ACTIVE_BORDER}
            style={{
              font: BUTTON_FONT,
              textAlign: 'center',
              fillStyle: PANEL.gold,
            }}
            onClick={this.leave}
          />
        )}
      </view>
    )
  },

  render () {
    if (this.videoName) {
      return this.renderVideo()
    }
    if (this.empty) {
      return this.renderEmpty()
    }
    this.tick()
    if (this.finished) {
      return null
    }
    const frame = this.frames[this.index] || {}
    const screen = this.$render.getScreenSize
      ? this.$render.getScreenSize()
      : this.$config.screen
    const lines = this.renderLines(frame.text)
    const lineHeight = 1.3
    const textHeight = Math.max(1, lines.length * lineHeight)

    return (
      <view
        position={{ x: 0, y: 0 }}
        size={{ width: screen.width, height: screen.height }}
        bgColor={PANEL.panel}
        onClick={this.onClick}
      >
        {frame.image && (
          <view
            image={frame.image}
            position={{ x: 0, y: 0 }}
            size={{ width: screen.width, height: screen.height }}
          />
        )}
        <view
          align="center"
          verticalAlign="middle"
          position={{
            x: screen.width / 2,
            y: (screen.height - textHeight) / 2,
          }}
        >
          {lines}
        </view>
        <view
          align="center"
          text="点击继续"
          position={{ x: screen.width / 2, y: screen.height - 2 }}
          style={{ font: BUTTON_FONT, fillStyle: PANEL.gold }}
        />
      </view>
    )
  },
}
