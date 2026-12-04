export default class EventEmitter {
  constructor(mixin) {
    this.event = Object.create(null);
    this.mixin = mixin;
  }

  // 监听
  on(type, listener) {
    (this.event[type] || (this.event[type] = [])).push(listener);
    return listener;
  }

  // 一次性监听：触发前先摘掉自己，重入 emit 也不会重复调用
  once(type, listener) {
    const wrapper = (...args) => {
      this.off(type, wrapper);
      return listener.apply(this, args);
    };
    wrapper.$origin = listener;
    return this.on(type, wrapper);
  }

  // 发送监听
  // 第三个参数 next 供需要延续事件链的场景使用（例如战斗结束后移除地图块）。
  // 单个监听器抛错不应中断「其他监听器」的执行，但整条事件链必须视为失败：
  // EventBlock 依赖 emit(...)===false 决定是否停下主角。原实现取「最后一个非
  // undefined 返回值」，前一个监听器的 false 会被后一个的 true 覆盖，异常也被
  // 吞成 undefined，结果就是踩上怪格却没进战斗、后续 removeBlock 照常执行。
  emit(type, data, next) {
    const listeners = this.event[type] || (this.event[type] = []);
    let result;
    let aborted = false;
    // 复制一份：监听器可能在回调里 off/once，避免遍历中下标漂移
    listeners.slice().forEach((fn) => {
      let value;
      try {
        value = fn.call(this, data, this.mixin, next);
      } catch (error) {
        console.error(`[EventEmitter] ${type} 监听异常`, error);
        aborted = true;
        return;
      }
      if (value === false) {
        aborted = true;
      }
      if (value !== undefined) {
        result = value;
      }
    });
    return aborted ? false : result;
  }

  // 移除监听器
  off(type, listener) {
    const listeners = this.event[type];
    if (!listeners || !listener) {
      return;
    }
    // 支持用 once 的原始函数反查包装函数；找不到时不能 splice(-1) 误删最后一个
    const index = listeners.findIndex(
      (fn) => fn === listener || fn.$origin === listener
    );
    if (index >= 0) {
      listeners.splice(index, 1);
    }
  }

  registry(...events) {
    events.forEach((event) => {
      Object.entries(event).forEach(([key, value]) => {
        this.on(key, value);
      });
    });
  }
}
