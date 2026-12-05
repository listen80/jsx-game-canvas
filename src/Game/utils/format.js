// 属性字符串 DSL 的取值解析。
// 默认是「加减量」（hero.atk:3 = 攻击 +3）。
// 以 * 开头的是「倍数」（hero.hp:*2 = 当前生命 ×2，hero.atk:*4/3 = 攻击 ×4/3），
// 用于原版里按比例成长的两个道具：圣水（生命翻倍）、十字架（生命与攻防各 +1/3）。
// 倍数项在 setSave 里取整应用，不参与 checkSave 的条件判断。
const parseValue = (raw) => {
  const text = String(raw === undefined || raw === null ? '' : raw).trim()
  if (!text.startsWith('*')) {
    return Number(text) || 0
  }
  const body = text.slice(1)
  const [num, den] = body.split('/')
  const ratio = (Number(num) || 0) / (den === undefined ? 1 : Number(den) || 1)
  return { mul: ratio }
}

export function convertPropertyStr (str) {
  const o = {}
  String(str || '').split('&').forEach((str) => {
    const arr = str.split('.')
    if (arr.length === 1) {
      arr.unshift('')
    }
    const [context, propertyStr] = arr
    // 同一 context 出现多段时（如 hero.exp:-100&hero.lv:1）不能重建对象，
    // 否则前一段的字段被静默覆盖，扣经验等效果丢失。
    o[context] = o[context] || {}
    propertyStr.split(';').forEach(v => {
      const [key, value] = v.split(':')
      o[context][key] = parseValue(value)
    })
  })
  return o
}

// 是否是倍数项（setSave / describeProperty 共用判定）
export const isMultiply = (value) =>
  !!value && typeof value === 'object' && typeof value.mul === 'number'
