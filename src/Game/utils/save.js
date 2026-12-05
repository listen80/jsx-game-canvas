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

// 自动存档：战斗开始/开门/换层等"有代价的不可逆操作"前自动快照，
// 占用第 6 存档位（手动存档只剩 1-5 位），读档弹窗里可随时取回。
export const AUTO_SLOT_INDEX = SLOT_COUNT - 1

export function saveAuto (save) {
  return saveSlot(AUTO_SLOT_INDEX, save)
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

// ===== 导出 / 导入（跨设备备份与分享）=====

// 导出全部进度：最近存档镜像 + 6 个手动槽位，一个 JSON 打包。
export function exportSave () {
  return {
    version: 1,
    exportedAt: Date.now(),
    game: loadGame() || null,
    slots: getStorage(SLOT_KEY) || {},
  }
}

// 导入：接受两种格式——
//   1. exportSave 的完整包 { game, slots }
//   2. 单份存档对象（有 hero/mapId 的 save），写入最近存档镜像
// 返回 null 表示成功，否则返回错误文案。
export function importSave (data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return '内容不是有效的 JSON 对象'
  }
  if (data.hero && data.mapId) {
    setStorage('game', data)
    return null
  }
  if (data.game !== undefined || data.slots !== undefined) {
    if (data.slots !== undefined) {
      if (typeof data.slots !== 'object' || Array.isArray(data.slots)) {
        return 'slots 字段格式不正确'
      }
      setStorage(SLOT_KEY, data.slots)
    }
    if (data.game !== undefined) {
      if (data.game !== null && typeof data.game !== 'object') {
        return 'game 字段格式不正确'
      }
      setStorage('game', data.game)
    }
    return null
  }
  return '无法识别的存档格式（需要完整导出包或单份存档）'
}

export const setSave = ($state, data, next) => {
  Object.entries(data).forEach(([context, keyValues]) => {
    // 缺失的命名空间就地建对象：首次写 flags.*（封印、通关标记）时
    // $state.save[context] 还是 undefined，原写法 saveData[key] 会直接抛错
    const saveData = context
      ? ($state.save[context] || ($state.save[context] = {}))
      : $state.save
    Object.entries(keyValues).forEach(([key, value]) => {
      saveData[key] = (saveData[key] || 0) + value
    })
  })
  next && next()
}

export const checkSave = ($state, data) => {
  return Object.entries(data).every(([context, keyValues]) => {
    // 只读检查：命名空间不存在按空对象处理（= 全 0，视为不满足），
    // 不能因为玩家还没拿到过该类道具就抛异常中断整条事件链
    const saveData = (context ? $state.save[context] : $state.save) || {}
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
