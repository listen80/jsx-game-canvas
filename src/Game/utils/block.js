import { blockDisplayName, terrainRule } from "@/utils/rules";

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

// 战斗胜利后，在怪物所在格播放击倒动画（X 标记）。动画播完由图块自身
// 持久化摘除；拿不到活动实例（已被销毁/换层）时返回 false，由调用方兜底摘格。
export function playDefeatAnimOnBlock($state, blockKey) {
  if (!blockKey || !$state || !$state.blockRegistry) {
    return false;
  }
  const block = $state.blockRegistry[blockKey];
  if (block && typeof block.playDefeatAnim === "function") {
    block.playDefeatAnim();
    return true;
  }
  return false;
}

// 需要钥匙才能开的门。图元级配置（哪把钥匙、钥匙叫什么、缺钥匙说什么）
// 全部在 Data/rules.json 的 terrains 里，这里只保留「哪些是钥匙门」这一结构，
// 供渲染/命中判定复用（真正的交互文案由规则表提供）。
export const KEY_DOORS = ["yellowDoor", "redDoor", "blueDoor"];

// 纯障碍门：钢门在原版里是堵死的隔断，撞上去只该停在门前，不能踩上去。
// 特殊门（花形门）同样不该踩穿：MT2 那扇要等小偷来开，MT23s 那扇要三杖齐备。
// 早先只把黄/红/蓝门算实心，它们落到 Floor 的「/Door$/ 撞门后可进入」分支，
// 撞一下就走上去了 —— MT22 的钢门墙、MT2 的小偷门因此形同虚设。
// 现在「是否实心」也由图元规则（terrains.<name>.solid）决定，代码不再点名。
export function isSolidTerrain(name) {
  const rule = terrainRule(name);
  return rule.solid === true;
}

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

// 取一个图块的中文名。名称表在 Data/rules.json 的 blockNames；
// 未收录的（怪物/道具/NPC）走 unknownBlock 兜底文案。
export function blockName(block) {
  const d = block && block.data;
  return blockDisplayName(d && d.name);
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
// 规则表里标了 solid 的图元（钥匙门、钢门、花形门）都算实心。
export function isSolidBlock(block) {
  if (!block || !block.data) {
    return false;
  }
  const { type, name } = block.data;
  if (type === "npcs") {
    return true;
  }
  // 终局 Boss（魔龙/血影）是守门怪：撞上只能停在相邻格触发交互，不允许踩上它的身体。
  if (type === "boss") {
    return true;
  }
  // 门：图集已迁到 animates，实心判定按规则表 solid，不再绑定 terrains 类型。
  if ((type === "terrains" || type === "animates") && isSolidTerrain(name)) {
    return true;
  }
  return false;
}

// 规则表里配了 keyItem 的图元就是钥匙门，撞上时走「先扣钥匙、再开门」。
export const isKeyDoor = (name) => KEY_DOORS.includes(name) || !!terrainRule(name).keyItem;
