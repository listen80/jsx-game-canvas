export default class EventEmitter {
  constructor (mixin) {
    this.event = {}
    this.mixin = mixin
  }

  // 监听
  on (type, listener) {
    this.event[type] = this.event[type] || []
    this.event[type].push(listener)
  }

  // 发送监听
  // 第三个参数 next 供需要延续事件链的场景使用（例如战斗结束后移除地图块）
  emit (type, data, next) {
    this.event[type] = this.event[type] || []
    let result
    this.event[type].forEach((fn) => {
      const value = fn.call(this, data, this.mixin, next)
      if (value !== undefined) {
        result = value
      }
    })
    return result
  }

  // 移除监听器
  off (type, listener) {
    this.event[type] = this.event[type] || []
    const index = this.event[type].indexOf(listener)
    this.event[type].splice(index, 1)
  }

  registry (...events) {
    events.forEach((event) => {
      Object.entries(event).forEach(([key, value]) => {
        this.on(key, value)
      })
    })
  }
}
