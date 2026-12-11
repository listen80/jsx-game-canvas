import { setStorage, getStorage, clone } from "Engine"
import { convertPropertyStr, isMultiply } from "@/utils/format"

// 24 层早期拆成 MT24 / MT24s 两张地图（魔龙 / 血影），现在只有一张 MT24，
// Boss 由地图事件按 flags.sealOpen 二选一。旧存档若还指向已删除的 MT24s，
// maps[mapId] 查不到会让画面退回标题页，读档时顺手归一。
const LEGACY_MAP_IDS = { MT24s: 'MT24' }

const normalizeSave = (save) => {
  if (save && LEGACY_MAP_IDS[save.mapId]) {
    save.mapId = LEGACY_MAP_IDS[save.mapId]
  }
  return save
}

export function saveGame (save) {
  return setStorage('game', toPersistable(save))
}

// 纯模板静态清单（楼层全集 / 商店全集）运行时从 $config.save 取，不随存档复制，
// 减小落盘体积；读档时缺省回退模板默认值。内存里的 $state.save 仍保留这些字段。
const STATIC_SAVE_FIELDS = ['floors', 'allShops']

const toPersistable = (save) => {
  const copy = clone(save)
  STATIC_SAVE_FIELDS.forEach((field) => {
    delete copy[field]
  })
  // 已下线的聚合开关（全图开放）：旧档可能残留该布尔，落盘时一并剥离，不再随存档复制。
  if (copy.settings && typeof copy.settings === "object") {
    delete copy.settings.freeAccess
  }
  // 击杀记录只存存在标记；战败记录只留战力快照，剥离没有读取点的名称/时间戳。
  if (copy.killedMonsters && typeof copy.killedMonsters === 'object') {
    Object.keys(copy.killedMonsters).forEach((key) => {
      copy.killedMonsters[key] = true
    })
  }
  if (copy.failedMonsters && typeof copy.failedMonsters === 'object') {
    Object.keys(copy.failedMonsters).forEach((key) => {
      const rec = copy.failedMonsters[key]
      const hero = (rec && rec.hero) || { atk: 0, def: 0, lv: 0 }
      copy.failedMonsters[key] = { hero }
    })
  }
  return copy
}

export function loadGame () {
  return normalizeSave(getStorage('game'))
}

// 设置随存档走：速度/音效/各测试开关都挂在 save.settings 上，跟存档一起存读。
// 旧版曾把设置存独立键 gameSettings，这里只在存档里没有 settings 时做一次性回填迁移。
const SETTINGS_KEY = 'gameSettings'

export function loadSettings (defaults, savedSettings) {
  const settings = Object.assign({}, defaults, savedSettings && typeof savedSettings === 'object' ? savedSettings : {})
  const legacy = getStorage(SETTINGS_KEY)
  if ((!savedSettings || !Object.keys(savedSettings).length) && legacy && typeof legacy === 'object') {
    Object.assign(settings, legacy)
  }
  // 一次性迁移：FPS 的默认值由「开」改成「关」，旧存值不带版本号时强制回到默认。
  if (legacy && typeof legacy === 'object' && legacy.settingsVersion === undefined) {
    settings.showFps = defaults && defaults.showFps === true
  }
  settings.settingsVersion = 1
  return settings
}

export function saveSettings (settings) {
  // settings 已是当前存档对象的引用，随 saveGame/saveSlot 落盘，不再写独立键。
  settings.settingsVersion = 1
  return settings
}

// 四个存档位：0～2 手动，第 4 位（index 3）留给自动存档。
const SLOT_KEY = 'gameSlots'
export const SLOT_COUNT = 4

// 内存镜像：getStorage 每次都 JSON.parse 整包槽位，快速战斗/连开连关
// 存档面板时会反复解析。读走缓存、写同时更新缓存并推迟落盘。
let slotsCache = null
let slotsWriteTimer = null

function readSlots () {
  if (slotsCache) {
    return slotsCache
  }
  slotsCache = getStorage(SLOT_KEY) || {}
  return slotsCache
}

function flushSlots () {
  if (slotsWriteTimer) {
    clearTimeout(slotsWriteTimer)
    slotsWriteTimer = null
  }
  if (slotsCache) {
    setStorage(SLOT_KEY, slotsCache)
  }
}

// 落盘推迟约 120ms：战斗/开门的自动存档不该把 JSON.stringify 卡在动作帧。
// 页面隐藏/关闭前强制 flush。
function scheduleSlotsWrite () {
  if (slotsWriteTimer) {
    clearTimeout(slotsWriteTimer)
  }
  slotsWriteTimer = setTimeout(flushSlots, 120)
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushSlots()
    }
  })
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', flushSlots)
  }
}

// 只认结构完整的槽位：旧版本/手工改过的 localStorage 可能留下 { savedAt } 之类
// 缺 save 的残片，直接渲染会在 SaveSlots 读 data.mapId 时抛异常并停掉渲染循环。
const validSlot = (slot) => (slot && slot.save && typeof slot.save === 'object'
  ? Object.assign(slot, { save: normalizeSave(slot.save) })
  : null)

// 6 槽位时代的自动档在第 6 位（index 5）。槽位收缩到 4 个后，旧自动档如果
// 还能用、而新的第 4 位是空的，就搬到 index 3，免得老玩家白白丢一份自动存档。
function migrateAutoSlot (raw) {
  if (raw[AUTO_SLOT_INDEX] || !raw[5]) {
    return
  }
  if (validSlot(raw[5])) {
    raw[AUTO_SLOT_INDEX] = raw[5]
    delete raw[5]
    scheduleSlotsWrite()
  }
}

export function listSlots () {
  const raw = readSlots()
  migrateAutoSlot(raw)
  return Array.from({ length: SLOT_COUNT }, (_, index) => validSlot(raw[index]))
}

export function saveSlot (index, data) {
  const raw = readSlots()
  raw[index] = {
    save: toPersistable(data),
    savedAt: Date.now(),
  }
  scheduleSlotsWrite()
  return raw[index]
}

export function loadSlot (index) {
  const raw = readSlots()
  return validSlot(raw[index])
}

// 自动存档：战斗开始/开门/换层等"有代价的不可逆操作"前自动快照，
// 占用第 4 存档位（手动存档只剩 1-3 位），读档弹窗里可随时取回。
export const AUTO_SLOT_INDEX = SLOT_COUNT - 1

export function saveAuto (save) {
  return saveSlot(AUTO_SLOT_INDEX, save)
}

export function clearSlot (index) {
  const raw = readSlots()
  delete raw[index]
  scheduleSlotsWrite()
}

// 是否有任何可用存档：「最近存档」镜像或 6 个槽位任一非空。
// 标题页据此决定默认高亮「开始」还是「继续」，每帧都会问一次，
// 所以这里只做轻量检查：走内存缓存，不每帧 JSON.parse。
export function hasAnySave () {
  try {
    if (localStorage.getItem('game')) {
      return true
    }
    const raw = readSlots()
    return Object.keys(raw).some((key) => validSlot(raw[key]))
  } catch (e) {
    return false
  }
}

// 最近写入的槽位（按 savedAt 取最新），用于镜像缺失时「继续」的兜底。
export function latestSlot () {
  const raw = readSlots()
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
  // 先落盘，保证导出包包含尚未写入 localStorage 的最新槽位
  flushSlots()
  return {
    version: 1,
    exportedAt: Date.now(),
    game: loadGame() || null,
    slots: readSlots(),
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
      slotsCache = data.slots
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
      // 倍数项（hero.hp:*2）：按当前值放大后取整，不是累加。
      // 原版圣水「当前生命翻倍」、十字架「生命与攻防各 +1/3」都是比例型，
      // 用累加语义无法表达，且加成必须吃「交道具那一刻」的实时数值。
      if (isMultiply(value)) {
        saveData[key] = Math.floor((Number(saveData[key]) || 0) * value.mul)
        return
      }
      saveData[key] = (saveData[key] || 0) + value
    })
  })
  next && next()
}

// 限时条件：DSL 里写 timeLimit:N（单位秒），语义是「开局至今不超过 N 秒」。
// 这是纯判定用的伪字段，不落在 save 里，也不参与 setSave——否则会写进存档
// 并在下次读档后残留一个毫无意义的数值。
export const TIME_LIMIT_KEY = "timeLimit"

// 游戏时长（秒）。以 stats.startedAt 为起点：开局写入、读档沿用存档里的值，
// 所以读档不能用来规避限时。缺失 startedAt（极旧存档）按 0 处理。
export const elapsedSeconds = ($state) => {
  const stats = ($state.save && $state.save.stats) || {}
  if (!stats.startedAt) {
    return 0
  }
  return Math.max(0, (Date.now() - stats.startedAt) / 1000)
}

export const checkSave = ($state, data) => {
  return Object.entries(data).every(([context, keyValues]) => {
    const entries = Object.entries(keyValues)
    // timeLimit 没有命名空间（形如 timeLimit:1500，context 为空串）。
    // 超时直接判不满足，其余字段继续按「够扣」语义检查。
    const limit = context === ""
      ? entries.find(([key]) => key === TIME_LIMIT_KEY)
      : null
    if (limit && elapsedSeconds($state) > limit[1]) {
      return false
    }
    const rest = limit ? entries.filter(([key]) => key !== TIME_LIMIT_KEY) : entries
    if (!rest.length) {
      return true
    }
    // 只读检查：命名空间不存在按空对象处理（= 全 0，视为不满足），
    // 不能因为玩家还没拿到过该类道具就抛异常中断整条事件链
    const saveData = (context ? $state.save[context] : $state.save) || {}
    return rest.every(([key, value]) => {
      // 倍数项是写操作（hero.hp:*2），不是可判定的持有量：条件里出现它
      // 没有语义，直接跳过而不是拿对象参与 >= 0 的比较
      if (isMultiply(value)) {
        return true
      }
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
