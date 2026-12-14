
const FETCH_TIMEOUT_MS = 10000

// fetch 只在网络层失败时 reject，HTTP 404/500 会正常 resolve；更关键的是
// 挂起的请求永远不会落地，Loader.loading 就永远为 true，加载页卡死。
// 统一加超时并清掉定时器，失败交给 Loader.fail 推进进度。
function fetchWithTimeout (url) {
  if (typeof AbortController === 'undefined') {
    return fetch(url)
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  const clear = () => clearTimeout(timer)
  return fetch(url, { signal: controller.signal }).then(
    (response) => { clear(); return response },
    (error) => { clear(); throw error },
  )
}

// label 只用于告警定位（哪个资源表列数对不上），不改变解析结果。
export const formatText = (text, label = '') => {
  const o = Object.create(null)
  const dataArray = text.split(/\r?\n/)
  const keys = dataArray.shift().split(',')
  let widthWarned = false
  dataArray.forEach((row, index) => {
    if (!row.trim() || row.startsWith('//') || row.startsWith('#')) {
      return
    }
    const properties = row.split(',')
    const [id] = properties
    const item = { sy: index }
    // 只有 special 这类约定好的多值列才合并多余列。其他表多出来的列
    // 是表头/数据错位，合并会生成 "0," 这种脏值且静默掩盖错误：
    // 改为丢弃多余列，并对每张表只告警一次。
    const mergeExtra = properties.length > keys.length && keys[keys.length - 1] === 'special'
    if (properties.length > keys.length && !mergeExtra && !widthWarned) {
      widthWarned = true
      console.warn(`[formatText] ${label} 第 ${index + 2} 行有 ${properties.length} 列、表头只有 ${keys.length} 列，多余列已忽略`)
    }
    keys.forEach((key, i) => {
      const value = mergeExtra && i === keys.length - 1
        ? properties.slice(i).join(',')
        : properties[i]
      if (!value) {
        return
      }
      if (['id', 'name', 'type'].includes(key)) {
        item[key] = value
      } else {
        item[key] = isNaN(value) ? value : Number(value)
      }
    })
    o[id] = item
  })
  return o
}

export const loadImage = (src, callback) => {
  return new Promise(function (resolve, reject) {
    const img = new Image()
    img.addEventListener('load', () => {
      callback && callback(src, img)
      resolve(img)
    })
    img.addEventListener('error', () => reject(img))
    img.src = src
  })
}

export const loadSound = (src, callback) => {
  const audio = new Audio()
  audio.addEventListener('canplay', () => {
    callback && callback(src, audio)
  })
  // error 时不能把 audio 当作 (src, el) 回调：原写法 callback(audio)
  // 会让 el 变成 undefined，进而在 Sound.control 里 el.loop 赋值崩溃。
  // 传 (src, null) 让调用方自行降级。
  audio.addEventListener('error', () => callback && callback(src, null))
  audio.src = src
  return audio
}

export function loadJSON (url) {
  return fetchWithTimeout(url).then((data) => data.json())
}

export function loadText (url) {
  return fetchWithTimeout(url)
    .then((data) => data.text())
    .then((data) => formatText(data, url))
}
