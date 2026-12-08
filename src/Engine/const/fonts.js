// document.fonts 是较新的 API，老 WebView 可能没有 FontFaceSet。
// 探测必须容错，否则模块顶层 import 阶段就会抛错、整个 bundle 起不来。
export function checkFont (name, size = 16) {
  if (!document.fonts || typeof document.fonts.check !== 'function') {
    return false
  }
  return document.fonts.check(`${size}px ${name}`)
}

// 游戏主字体：站酷快乐体（OFL 免费商用），完整 TTF 放在 public/Fonts/，
// 由 Loader 用 FontFace API 注册并在首屏等就绪。
// FONT_FAMILY_NAME 是注册到 FontFace 的单一家族名；FONT_FAMILY 是挂到
// canvas font 字符串上的兜底栈（主字体未就绪时回退系统楷体/无衬线）。
export const FONT_FAMILY_NAME = 'ZCOOL KuaiLe'
export const FONT_FAMILY = `"${FONT_FAMILY_NAME}", "楷体", sans-serif`

export const fontsIos = [
  '娃娃体-简',
  '兰亭黑-简',
  '凌慧体-简',
  '翩翩体-简',
  '魏碑体-简',
  '雅痞体-简',
  '苹方-简',
  '楷体-简',
  '黑体-简',
  '宋体-简',
]

export const fontsAndroid = ['Roboto', 'Noto Sans', 'Droid']

export const fontsMircroSoft = ['楷体', '黑体', '宋体', '微软雅黑', '仿宋']

export const fonts = [...fontsMircroSoft, ...fontsIos, ...fontsAndroid]

// find 会把 (element, index, array) 传给回调；若直接传 checkFont，
// index 会覆盖 size 默认值，首个字体按 0px、第二个按 1px 探测。
// 用箭头函数只传 name，保证按 16px 探测。
export const fontFamily = fonts.find((name) => checkFont(name)) || '楷体'
