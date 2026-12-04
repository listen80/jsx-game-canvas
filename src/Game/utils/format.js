export function convertPropertyStr (str) {
  const o = {}
  str.split('&').forEach((str) => {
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
      o[context][key] = Number(value) || 0
    })
  })
  return o
}
