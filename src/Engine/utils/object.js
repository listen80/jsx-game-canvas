export function clone (obj) {
  // structuredClone 走二进制深拷贝，比 JSON.parse(JSON.stringify) 快一截，
  // 自动存档（战斗/开门/换层前 saveSlot）在动作帧里同步执行，这里是热路径。
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(obj)
    } catch (e) {
      // 含函数等不可克隆字段时退回 JSON 深拷贝
    }
  }
  return JSON.parse(JSON.stringify(obj))
}

export function merge (origin, obj) {
  if (typeof origin === 'object') {
    for (const i in origin) {
      if (obj[i] !== undefined) {
        origin[i] = merge(origin[i], obj[i])
      }
    }
  }
  return origin
}
