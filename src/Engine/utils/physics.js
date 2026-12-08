// 通用网格 BFS 寻路：grid[y][x] 为真值表示障碍；返回从起点邻格到终点的路径
// （逆序：靠近终点的节点在前），节点附带四邻域方向信息。无路径返回空数组。
// 网格结构由调用方提供，寻路算法本身不耦合具体游戏地图。
export const findPath = (start, dist, grid, width, height) => {
  const arrivedMap = new Map()
  const path = []
  if (start.x === dist.x && start.y === dist.y) {
    return []
  }
  function checkStep (step) {
    const { x, y } = step

    if (x === dist.x && y === dist.y) {
      while (step.start) {
        path.push(step)
        step = step.start
      }
      return false
    }
    if (
      (x < 0 ||
      y < 0 ||
      x >= width ||
      y >= height) ||
      grid[y][x] ||
      arrivedMap.has([x, y] + '') ||
      (x === start.x && y === start.y)) {
      return false
    }

    arrivedMap.set([x, y] + '', 1)
    return true
  }
  function getNextSteps (start) {
    const { x, y } = start
    const arr = [
      { x: x - 1, y, sy: 1, rad: Math.PI, dir: 'left' },
      { x: x + 1, y, sy: 2, rad: 0, dir: 'right' },
      { x, y: y + 1, sy: 0, rad: Math.PI * 0.5, dir: 'bottom' },
      { x, y: y - 1, sy: 3, rad: Math.PI * 1.5, dir: 'top' },
    ].map((v) => { v.start = start; return v }).filter(checkStep)
    return arr
  }
  const find = (starts, depth) => {
    if (depth === 0) {
      return
    }
    if (starts.length === 0) {
      return
    }
    const next = []
    for (const start of starts) {
      const t = getNextSteps(start)
      if (path.length) {
        return
      }

      next.push(...t)
    }

    find(next, depth - 1)
    return next
  }

  find([start], Infinity)
  return path.map((v) => {
    delete v.start
    return v
  })
}
