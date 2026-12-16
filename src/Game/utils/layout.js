// 竖排条目的居中布局：状态栏与操作栏都用同一套算法。
// 条目高 1 格、间距 gap，整列在可用高度内垂直居中，顶底留白一致。
export function centeredColumnLayout (count, screenHeight, gap = 0.2) {
  const rowsHeight = count + (count - 1) * gap
  const usableHeight = screenHeight - 2 // 从 y=1 到底部墙 y=height-1
  const firstY = (usableHeight - rowsHeight) / 2
  return { gap, firstY }
}

// 横排条目的均分布局：竖屏置顶 / 置底条带用。条目宽 slotW，整排在可用宽度内
// 从 x=1 起均分，两侧各留 1 格墙距。
export function centeredRowLayout (count, screenWidth, gap = 0.15) {
  const slotW = (screenWidth - 2 - (count - 1) * gap) / count
  return { gap, slotW, firstX: 1 }
}

// 弹窗中心坐标：按当前方向的设计格居中（横屏 23×13，竖屏 23×19）。
// 各弹窗面板用 align / verticalAlign middle 以该点为中心摆放。
export function designCenter (instance) {
  const screen = instance.$render && instance.$render.getScreenSize
    ? instance.$render.getScreenSize()
    : instance.$config.screen
  return { x: screen.width / 2, y: screen.height / 2 }
}
