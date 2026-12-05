// 楼层名统一出口。
//
// 第23层有三条支线：南（主线，通往地下层）、西（炎之灵杖）、东（冰之灵杖）。
// 所以 MT23s 就是普通的「第23层」，MT23w/MT23e 用元素名而不是「东/西」，
// 各处（操作栏、罗盘、存档槽位、本层情报）都走这里，避免各写一份后互相漂移。
const SPECIAL_NAMES = {
  MT23s: "第23层",
  MT23w: "第23层(炎)",
  MT23e: "第23层(冰)",
};

// 地图 JSON 还没加载时的兜底（罗盘/存档列表会按需拉取地图，名字可能晚一帧到）
export function fallbackFloorName(mapId) {
  if (!mapId) {
    return "未知楼层";
  }
  if (SPECIAL_NAMES[mapId]) {
    return SPECIAL_NAMES[mapId];
  }
  if (mapId === "MT0") {
    return "序章";
  }
  if (mapId === "MT24") {
    return "地下层";
  }
  const matched = /^MT(\d+)([esw])?$/.exec(mapId);
  if (!matched) {
    return mapId;
  }
  const direction = { e: "东", w: "西", s: "南" }[matched[2]];
  return `第${Number(matched[1])}层${direction ? `·${direction}` : ""}`;
}

// 取楼层名：特殊命名优先，其次地图 JSON 的 name，最后兜底
export function getFloorName(mapId, map) {
  if (!mapId) {
    return "未知楼层";
  }
  if (SPECIAL_NAMES[mapId]) {
    return SPECIAL_NAMES[mapId];
  }
  const name = map && map.name;
  return name || fallbackFloorName(mapId);
}
