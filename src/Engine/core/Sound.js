import { loadSound } from '../utils/http'

export default class Sound {
  constructor (config) {
    this.config = config
    this.sounds = Object.create(null)
    // 每个音频键的最新控制指令。未就绪音频的 canplay 回调读这里，
    // 而不是闭包捕获创建时的 control，避免 pause 后声音复活。
    this.pendingControl = Object.create(null)
    // 每个音频键最近一次 play 的时刻，用于丢掉 50ms 内的重复触发
    this.$lastPlayAt = Object.create(null)
    this.enabled = { bgm: true, se: true }
  }

  // 设置面板用：关闭某类声音时立即停掉正在播放的音频
  setEnabled (type, enabled) {
    this.enabled[type] = !!enabled
    if (!this.enabled[type]) {
      Object.keys(this.sounds).forEach((key) => {
        if (key.indexOf(`${type}/`) === 0) {
          const audio = this.sounds[key]
          audio && audio.pause()
          delete this.sounds[key]
          delete this.pendingControl[key]
        }
      })
    }
  }

  control (type, name, control) {
    if (!name) {
      return null
    }
    const key = `${type}/${name}`
    // 无论音频是否已就绪，都把最新指令记下来供 canplay 回调读取
    this.pendingControl[key] = control
    let audio = this.sounds[key]
    if (audio) {
      // 复用已缓存的音频，否则每次播放都 new Audio，旧对象无法统一停掉
      audio.loop = type === 'bgm'
      if (control === 'play') {
        // 连打（拾取/快速战斗/连续脚步）会在同一音频还没播完时反复
        // currentTime=0 + play()，Windows 上会触发解码/输出重置，主线程
        // 跟着抖一下。50ms 内的重复播放直接丢掉，观感上就是一串音效的
        // 第一响，不会听成卡顿。
        const now = Date.now()
        const last = this.$lastPlayAt[key] || 0
        if (now - last < 50) {
          return audio
        }
        this.$lastPlayAt[key] = now
        // 只有播到中途才需要显式回零：未开始（currentTime=0）或已播完
        // （ended）的音频 play() 本身就会从头放，Windows 上多余的 seek
        // 会触发解码/输出重置（实测 5~15ms），正是拾取/战斗瞬间的卡顿源。
        if (!audio.ended && audio.currentTime > 0) {
          try { audio.currentTime = 0 } catch (e) {}
        }
      }
      const p = audio[control]()
      p && p.catch && p.catch(() => {})
      return audio
    }
    audio = loadSound(`Sound/${type}/${name}`, (src, el) => {
      // stopAll 会删掉缓存；已被清理的加载回调不能再 start 播放，
      // 否则换层后上一层 BGM 会在 canplay 时复活。
      if (this.sounds[key] !== audio) {
        return
      }
      if (!el) {
        // 加载失败（error 回调传 null）：清掉坏对象，下次 play 能重新下载重试。
        // 原实现把它留在缓存里，之后每次 play 都复用这个加载失败的 Audio，
        // 永远静默且不会重试。
        delete this.sounds[key]
        delete this.pendingControl[key]
        return
      }
      el.loop = type === 'bgm'
      // 读最新指令：若期间调用了 pause，这里就是 'pause' 而非创建时的 'play'
      const cmd = this.pendingControl[key] || control
      if (cmd === 'play') {
        this.$lastPlayAt[key] = Date.now()
      }
      const p = el[cmd]()
      p && p.catch && p.catch(() => {})
    })
    this.sounds[key] = audio
    return audio
  }

  play (type, name) {
    if (this.enabled[type] === false) {
      return null
    }
    return this.control(type, name, 'play')
  }

  // 只解码并缓存一条声音，不主动播放。供首屏预加载使用；
  // 命中已有缓存直接返回，未就绪的 Audio 仍走 canplay / error 回调落地。
  ensureCached (type, name) {
    return new Promise((resolve) => {
      if (!type || !name) {
        return resolve()
      }
      const key = `${type}/${name}`
      if (this.sounds[key]) {
        return resolve(this.sounds[key])
      }
      const audio = loadSound(`Sound/${type}/${name}`, (src, el) => {
        // 加载期间缓存已被清理（stopAll / 关闭该类声音）：不要再落地到桶里。
        if (this.sounds[key] !== audio) {
          return resolve()
        }
        if (!el) {
          delete this.sounds[key]
          delete this.pendingControl[key]
          return resolve()
        }
        el.loop = type === 'bgm'
        resolve(el)
      })
      this.sounds[key] = audio
    })
  }

  // 首屏批量预加载：清单条目形如 "bgm/area1.mp3"，拆成 type/name 后逐条缓存。
  // 单条失败不影响其余声音，全部就绪（或失败）后 resolve。
  preload (soundList) {
    const jobs = (Array.isArray(soundList) ? soundList : []).map((entry) => {
      const slash = entry.indexOf('/')
      const type = slash > 0 ? entry.slice(0, slash) : 'se'
      const name = entry.slice(slash + 1)
      return this.ensureCached(type, name).catch(() => {})
    })
    return Promise.all(jobs)
  }

  // 停一个声音不应触发下载：未缓存时 control 会新建 Audio 并设置 src，
  // 那等于为了 pause 而发起一次无用的网络请求。这里先查缓存再操作。
  pause (type, name) {
    if (!name) {
      return null
    }
    const audio = this.sounds[`${type}/${name}`]
    if (!audio) {
      return null
    }
    return this.control(type, name, 'pause')
  }

  // 切换地图/回标题：停掉所有正在播放或尚未加载完成的声音
  stopAll () {
    Object.keys(this.sounds).forEach((key) => {
      const audio = this.sounds[key]
      if (audio) {
        audio.pause()
        try { audio.currentTime = 0 } catch (e) {}
      }
      delete this.sounds[key]
      delete this.pendingControl[key]
    })
  }
}
