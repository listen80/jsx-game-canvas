import { setStorage, getStorage } from './storage'
import { convertPropertyStr } from './format'
import { clone } from './object'

export function saveGame (save) {
  return setStorage('game', save)
}

export function loadGame () {
  return getStorage('game')
}

// 设置是全局偏好，不随任何存档走：在 A 档调好的速度/音效，读 B 档或开新游戏
// 都应保留。config.save.settings 只作默认值模板，用户的改动存独立键。
const SETTINGS_KEY = 'gameSettings'

export function loadSettings (defaults) {
  const stored = getStorage(SETTINGS_KEY)
  return Object.assign({}, defaults, stored && typeof stored === 'object' ? stored : {})
}

export function saveSettings (settings) {
  return setStorage(SETTINGS_KEY, settings)
}

// 六个独立存档位。保留上面的 game 键作为「继续」用的最近存档镜像，
// 旧存档/旧流程不受影响。
const SLOT_KEY = 'gameSlots'
export const SLOT_COUNT = 6

// 只认结构完整的槽位：旧版本/手工改过的 localStorage 可能留下 { savedAt } 之类
// 缺 save 的残片，直接渲染会在 SaveSlots 读 data.mapId 时抛异常并停掉渲染循环。
const validSlot = (slot) => (slot && slot.save && typeof slot.save === 'object' ? slot : null)

export function listSlots () {
  const raw = getStorage(SLOT_KEY) || {}
  return Array.from({ length: SLOT_COUNT }, (_, index) => validSlot(raw[index]))
}

export function saveSlot (index, data, shot) {
  const raw = getStorage(SLOT_KEY) || {}
  raw[index] = {
    save: clone(data),
    shot: shot || null,
    savedAt: Date.now(),
  }
  setStorage(SLOT_KEY, raw)
  return raw[index]
}

export function loadSlot (index) {
  const raw = getStorage(SLOT_KEY)
  return validSlot(raw && raw[index])
}

export function clearSlot (index) {
  const raw = getStorage(SLOT_KEY) || {}
  delete raw[index]
  setStorage(SLOT_KEY, raw)
}

// 是否有任何可用存档：「最近存档」镜像或 6 个槽位任一非空。
// 标题页据此决定默认高亮「开始」还是「继续」，每帧都会问一次，
// 所以这里只做轻量检查：镜像只判断 key 是否存在，不整包 JSON.parse。
export function hasAnySave () {
  try {
    if (localStorage.getItem('game')) {
      return true
    }
    const raw = localStorage.getItem(SLOT_KEY)
    if (!raw) {
      return false
    }
    const parsed = JSON.parse(raw)
    return Object.keys(parsed).some((key) => validSlot(parsed[key]))
  } catch (e) {
    return false
  }
}

// 最近写入的槽位（按 savedAt 取最新），用于镜像缺失时「继续」的兜底。
export function latestSlot () {
  const raw = getStorage(SLOT_KEY) || {}
  let best = null
  Object.keys(raw).forEach((key) => {
    const slot = validSlot(raw[key])
    if (slot && (!best || (slot.savedAt || 0) > (best.savedAt || 0))) {
      best = slot
    }
  })
  return best
}

export const setSave = ($state, data, next) => {
  Object.entries(data).forEach(([context, keyValues]) => {
    const saveData = context ? $state.save[context] : $state.save
    return Object.entries(keyValues).forEach(([key, value]) => {
      saveData[key] = (saveData[key] || 0) + value
    })
  })
  next && next()
}

export const checkSave = ($state, data) => {
  return Object.entries(data).every(([context, keyValues]) => {
    const saveData = context ? $state.save[context] : $state.save
    return Object.entries(keyValues).every(([key, value]) => {
      return (saveData[key] || 0) + value >= 0
    })
  })
}

export const setSaveByStr = ($state, data, next) => {
  setSave($state, convertPropertyStr(data), next)
}

export const checkSaveByStr = ($state, data) => {
  return checkSave($state, convertPropertyStr(data))
}
