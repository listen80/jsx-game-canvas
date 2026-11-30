
export const formatText = (text) => {
  const o = Object.create(null)
  const dataArray = text.split(/\r?\n/)
  const keys = dataArray.shift().split(',')
  dataArray.forEach((row, index) => {
    if (!row.trim() || row.startsWith('//') || row.startsWith('#')) {
      return
    }
    const properties = row.split(',')
    const [id] = properties
    const item = { sy: index }
    keys.forEach((key, index) => {
      const value = properties[index]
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

export const loadMovie = (src, callback) => {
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
  return fetch(url).then((data) => data.json())
}

export function loadText (url) {
  return fetch(url)
    .then((data) => data.text())
    .then((data) => formatText(data))
}

export function loadFont ({ name, url }) {
  const fontface = new FontFace(name, `url("${url}")`)
  document.fonts.add(fontface)
  fontface.load()
  return fontface.loaded
}
