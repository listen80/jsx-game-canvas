import { loadSound } from '../utils/http'

export default class Sound {
  constructor (config) {
    this.config = config
    this.sounds = Object.create(null)
    this.total = Infinity
  }

  control (type, name, control) {
    if (!name) {
      return null
    }
    return loadSound(`Sound/${type}/${name}`, (src, el) => {
      if (!el) {
        return
      }
      el.loop = type === 'bgm'
      const p = el[control]()
      p && p.catch && p.catch((e) => e && console.log(e))
    })
  }

  play (type, name) {
    return this.control(type, name, 'play')
  }

  pause (type, name) {
    return this.control(type, name, 'pause')
  }
}
