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

// 纯障碍门：钢门在原版里是堵死的隔断，撞上去只该停在门前，不能踩上去。
// 特殊门（花形门）同样不该踩穿：MT2 那扇要等小偷来开，MT23s 那扇要三杖齐备。
// 早先只把黄/红/蓝门算实心，它们落到 Floor 的「/Door$/ 撞门后可进入」分支，
// 撞一下就走上去了 —— MT22 的钢门墙、MT2 的小偷门因此形同虚设。
export const SOLID_TERRAINS = ["steelDoor", "specialDoor"];

// 暗墙：外观与空地相同的隐形墙。首次撞上揭示为黄墙（写入 save.revealedDarkWalls
// 永久记录，读档/换层回来仍是墙），BFS 与实心判定都把它当障碍。
export const DARK_WALL = "darkWall";

// 单向箭头：进入该格必须沿箭头方向移动，离开方向不限（反向穿行被挡）。
// 图集里没有箭头图素，渲染用文字符号（ARROW_GLYPHS）代替。
export const ARROW_DIRS = {
  arrowUp: [0, -1],
  arrowDown: [0, 1],
  arrowLeft: [-1, 0],
  arrowRight: [1, 0],
};

export const ARROW_GLYPHS = {
  arrowUp: "↑",
  arrowDown: "↓",
  arrowLeft: "←",
  arrowRight: "→",
};

// 图块英文 name → 中文名，用于撞上障碍时的屏幕提示（「前面是岩浆，无法通过」）。
// mapping.dat 只有英文 id，没有中文列；这里覆盖所有会挡路或值得点名的图元。
// 没收录的走兜底「障碍物」，避免提示里冒出英文或空白。
const BLOCK_NAMES = {
  yellowWall: "黄墙",
  whiteWall: "白墙",
  blueWall: "蓝墙",
  darkWall: "暗墙",
  star: "星星",
  lava: "岩浆",
  ice: "冰面",
  blueShopLeft: "商店柜台",
  blueShopRight: "商店柜台",
  "blueShop-left": "商店柜台",
  "blueShop-right": "商店柜台",
  steelDoor: "钢门",
  specialDoor: "花形门",
  yellowDoor: "黄门",
  redDoor: "红门",
  blueDoor: "蓝门",
  arrowUp: "向上箭头",
  arrowDown: "向下箭头",
  arrowLeft: "向左箭头",
  arrowRight: "向右箭头",
  upFloor: "上楼楼梯",
  downFloor: "下楼楼梯",
};

// 取一个图块的中文名；非图块（怪物/道具/NPC）或没收录的给兜底文案。
export function blockName(block) {
  const d = block && block.data;
  if (!d) {
    return "障碍物";
  }
  return BLOCK_NAMES[d.name] || "障碍物";
}

export const isDarkWallBlock = (block) =>
  !!(block && block.data && block.data.type === "terrains" && block.data.name === DARK_WALL);

export const arrowDirOf = (block) => {
  const d = block && block.data;
  return d && d.type === "terrains" && ARROW_DIRS[d.name] ? ARROW_DIRS[d.name] : null;
};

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
  if (type === "terrains" && (KEY_DOORS.includes(name) || SOLID_TERRAINS.includes(name))) {
    return true;
  }
  return false;
}
