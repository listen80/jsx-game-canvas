// 竖排条目的居中布局：状态栏与操作栏都用同一套算法。
// 条目高 1 格、间距 gap，整列在可用高度内垂直居中，顶底留白一致。
export function centeredColumnLayout(count, screenHeight, gap = 0.2) {
  const rowsHeight = count + (count - 1) * gap;
  const usableHeight = screenHeight - 2; // 从 y=1 到底部墙 y=height-1
  const firstY = (usableHeight - rowsHeight) / 2;
  return { gap, firstY };
}
