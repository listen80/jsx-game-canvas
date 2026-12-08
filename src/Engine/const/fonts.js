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
