// 楼梯落点计算：换层后主角应该站在目标层「那一段楼梯」上，而不是梯子旁边的空地。
//
// 判定依据不是坐标，而是目标层里指回出发层的那个楼梯块：
// 上楼走的梯子，在上一层就是「下楼」块（value 88），反之亦然。
// 这样即便两层楼梯坐标并不相同（例如 9 层 (7,7) 对 10 层 (6,7)），也能对上。
//
// 楼层里还有别的换层块（如 23s 特殊门 85、24 层 Boss 战斗后换层），
// 它们不是楼梯，找不到就沿用地图 JSON 里写的落点。

const UP_FLOOR = 87;
const DOWN_FLOOR = 88;

const isStair = (value) => value === UP_FLOOR || value === DOWN_FLOOR;

// 取某格事件链里的 loadMap 目标层
function loadMapTarget(block) {
  const events = (block && block.events) || [];
  const hit = events.find((event) => event && event.type === "loadMap");
  if (!hit) {
    return null;
  }
  const data = hit.data;
  if (typeof data === "string") {
    return data;
  }
  return (data && (data.mapId || data.id)) || null;
}

function stairBlocks(map) {
  const events = (map && map.mapEvents) || [];
  return events.filter((block) => block && isStair(block.value));
}

// 目标层里指回 backTo 的那一段楼梯的坐标；找不到返回 null
export function stairBackTo(map, backTo) {
  if (!backTo) {
    return null;
  }
  const hit = stairBlocks(map).find((block) => loadMapTarget(block) === backTo);
  return hit ? { x: hit.x, y: hit.y } : null;
}

// 进入某层的落脚点（罗盘跳层用）：优先取该层通往上一层的「下楼」梯，
// 也就是从下一层走上来时站的那一格；没有下楼梯时退回任意楼梯。
// 连楼梯都没有的层（如 24 层只有 Boss 与特殊门）退回到「别的层指向本层的
// loadMap 落点」，那正是正常路线走进这一层时会站的位置；再找不到返回 null。
export function entryStair(map, { maps, mapId } = {}) {
  const blocks = stairBlocks(map);
  const down = blocks.find((block) => block.value === DOWN_FLOOR);
  const pick = down || blocks[0];
  if (pick) {
    return { x: pick.x, y: pick.y };
  }
  // 没有楼梯的层可以在 JSON 里显式写 entry：正常路线走进这一层时站的那一格
  if (map && map.entry && Number.isFinite(map.entry.x)) {
    return { x: map.entry.x, y: map.entry.y };
  }
  if (!maps || !mapId) {
    return null;
  }
  for (const from of Object.keys(maps)) {
    if (from === mapId) {
      continue;
    }
    const src = maps[from];
    const events = (src && src.mapEvents) || [];
    for (const block of events) {
      if (!block) {
        continue;
      }
      const hit = ((block.events) || []).find((event) => event && event.type === "loadMap");
      const data = hit && hit.data;
      const target = typeof data === "string" ? data : data && (data.mapId || data.id);
      if (target === mapId && data && data.position) {
        return { x: data.position.x, y: data.position.y };
      }
    }
  }
  return null;
}
