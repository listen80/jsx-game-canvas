// 遍历一张地图里所有图块（地形矩阵 + 事件列表），回调收到 (value, x, y)。
// 图鉴统计与本层情报都要做这件事，抽出来避免两处各写一遍、过滤规则漂移。
export function forEachMapBlock(map, callback) {
  if (!map || typeof callback !== "function") {
    return;
  }
  (map.mapTerrains || []).forEach((row, y) => {
    row.forEach((value, x) => callback(value, x, y));
  });
  (map.mapEvents || []).forEach((item) => callback(item.value, item.x, item.y));
}
