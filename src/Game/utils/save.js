import { setStorage, getStorage } from './storage'
import { convertPropertyStr } from './format'
import { clone } from './object'

export function saveGame (save) {
  return setStorage('game', save)
}

export function loadGame () {
  return getStorage('game')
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
