// 图块/障碍在 mapsDestroyTerrains 与 blockRegistry 里的唯一键格式。
// 历史上有 String([mapId,x,y]) 与 [mapId,x,y].join(",") 两种写法，
// 结果相同但容易在新增代码时写偏，统一走这里。
export const getBlockKey = (mapId, x, y) => [mapId, x, y].join(",");

export function markDestroyed($state, key, next) {
  if (!$state.save.mapsDestroyTerrains) {
    $state.save.mapsDestroyTerrains = {};
  }
  if (key != null) {
    $state.save.mapsDestroyTerrains[key] = true;
  }
  next && next();
}

// 需要钥匙才能开的门（门本身是实心块：撞门时站在门前，不会踩上门格）
export const KEY_DOORS = ["yellowDoor", "redDoor", "blueDoor"];

// 判断一个图块是不是「实心交互块」：
// 主角撞上去不能踩上该格，只能停在相邻格触发它的交互。
// - NPC（仙子/商人/老爷爷…）：撞上触发对话，人物不移动到 NPC 身上
// - 门：撞上先判钥匙，有钥匙开门、无钥匙弹提示，人物同样不移动到门格
export function isSolidBlock(block) {
  if (!block || !block.data) {
    return false;
  }
  const { type, name } = block.data;
  if (type === "npcs") {
    return true;
  }
  if (type === "terrains" && KEY_DOORS.includes(name)) {
    return true;
  }
  return false;
}
