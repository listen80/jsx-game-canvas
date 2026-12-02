import { loadSound } from '../utils/http'

export default class Sound {
  constructor (config) {
    this.config = config
    this.sounds = Object.create(null)
    this.enabled = { bgm: true, se: true }
    this.total = Infinity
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
        }
      })
    }
  }

  control (type, name, control) {
    if (!name) {
      return null
    }
    const key = `${type}/${name}`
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
      if (!el || this.sounds[key] !== audio) {
        return
      }
      el.loop = type === 'bgm'
      const p = el[control]()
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

  pause (type, name) {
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
    })
  }
}
