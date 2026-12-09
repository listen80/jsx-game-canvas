import { checkSaveByStr } from "@/utils/save";

// 同一格可以挂多套候选事件，靠 when / unless 按存档状态挑一套渲染。
// 典型用法：24 层只有一张图，交了灵杖（flags.sealOpen）出现血影，否则出现魔龙
// —— 不再为此复制一整张 MT24s。
// 条件与 if / requireFlag 共用同一套 DSL（「够扣」语义），所以写入 +1 的
// 标记要用 :−1 读取。
export function eventVisible(item, $state) {
  if (!item) {
    return true;
  }
  // 没有存档上下文（数据体检、编辑器预览）时按「全都在」处理
  if (!$state || !$state.save) {
    return true;
  }
  if (item.when && !checkSaveByStr($state, item.when)) {
    return false;
  }
  if (item.unless && checkSaveByStr($state, item.unless)) {
    return false;
  }
  return true;
}

// 遍历一张地图里所有图块（地形矩阵 + 事件列表），回调收到 (value, x, y)。
// 图鉴统计与本层情报都要做这件事，抽出来避免两处各写一遍、过滤规则漂移。
// 传了 $state 就按 when / unless 过滤掉当前不存在的候选图块。
export function forEachMapBlock(map, callback, $state) {
  if (!map || typeof callback !== "function") {
    return;
  }
  (map.mapTerrains || []).forEach((row, y) => {
    row.forEach((value, x) => callback(value, x, y));
  });
  (map.mapEvents || []).forEach((item) => {
    if (!eventVisible(item, $state)) {
      return;
    }
    callback(item.value, item.x, item.y);
  });
}
