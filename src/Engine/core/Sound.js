import { loadSound } from '../utils/http'

export default class Sound {
  constructor (config) {
    this.config = config
    this.sounds = Object.create(null)
    // 每个音频键的最新控制指令。未就绪音频的 canplay 回调读这里，
    // 而不是闭包捕获创建时的 control，避免 pause 后声音复活。
    this.pendingControl = Object.create(null)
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
        try { audio.currentTime = 0 } catch (e) {}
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
