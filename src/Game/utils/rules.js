// 图元交互规则表：把「撞上去说什么、哪些块实心、钥匙叫什么」这类
// 原本散落在代码里的文案与开关收进 Data/rules.json，代码只保留取值钩子。
//
// 设计原则：
// - DEFAULTS 是代码内置的兜底（rules.json 缺失/加载失败时行为与旧版一致），
//   与 public/Data/rules.json 的首屏内容保持同步；
// - 地图 JSON 可用自己的 rules 字段覆盖单个图元（例如某层想关掉星星提示）；
// - 文案支持 {name} {key} 这类占位符，未传的变量替换成空串。
const DEFAULTS = {
  blockNames: {
    yellowWall: "黄墙",
    blueWall: "蓝墙",
    darkWall: "暗墙",
    specialWall: "特殊墙",
    star: "星星",
    lava: "岩浆",
    curseNet: "诅咒网",
    lavaNet: "熔岩网",
    poisonNet: "毒网",
    weakNet: "虚弱网",
    steelDoor: "钢门",
    specialDoor: "花形门",
    rubble: "塌方路面",
    yellowDoor: "黄门",
    redDoor: "红门",
    blueDoor: "蓝门",
    arrowUp: "向上箭头",
    arrowDown: "向下箭头",
    arrowLeft: "向左箭头",
    arrowRight: "向右箭头",
    upFloor: "上楼楼梯",
    downFloor: "下楼楼梯",
  },
  messages: {
    outOfBounds: "无法到达那里",
    arrowBlocked: "单向通行，只能沿箭头方向前进",
    darkWallFound: "发现暗墙！",
    blocked: "前面是{name}，无法通过",
    keyDoorLocked: "你没有{key}",
    itemPick: "获得{name}{detail}",
    unknownBlock: "障碍物",
    // 战斗提示
    enemyFallback: "这只怪物",
    battleLost: "「{enemy}」曾让你战败，无法再次攻击",
    battleNoBreak: "攻击不足以破防",
    battleCantWin: "预计损失 {damage} 点生命，你只有 {hp} 点",
    battleBlocked: "「{enemy}」打不过：{reason}",
    quickBattle: "快速战斗：击败{enemy}，获得{money}金币、{exp}经验",
    // 存档 / 读档
    saveMissing: "没有找到存档",
    saveOk: "存档成功",
    saveAutoSlot: "存档位 4 是自动存档，系统会在战斗/开门/换层前自动更新",
    saveDone: "已存入存档位 {index}",
    saveFail: "存档失败，存储空间可能已满",
    saveEmpty: "存档位 {index} 是空的",
    loadDone: "已读取存档位 {index}",
    clearDone: "已清除存档位 {index}",
    clearFail: "清除存档失败",
    backToFloor: "已回到{floor}",
    mapLoadFail: "地图加载失败，请稍后重试",
    sealedBlocked: "这里还被封印着，暂时过不去。",
    // 能力未解锁（洞察 / 罗盘 / 商店）
    lockInsight: "目前无法使用洞察：还没拿到圣光徽",
    lockCompass: "目前无法使用罗盘：还没拿到风之罗盘",
    lockShop: "目前无法使用商店：还没和任何商人打过交道",
  },
  // solid：撞上去人物不移动，只触发该块自己的交互
  // keyItem/keyName：需要哪把钥匙、这把钥匙的中文名
  // blockedMessage：撞上但过不去时说的话。空串 = 静默，不弹提示；
  // 值若与 messages 里的键同名则套用该模板，否则按原文（同样支持占位符）
  terrains: {
    yellowDoor: { solid: true, keyItem: "yellowKey", keyName: "黄色钥匙", blockedMessage: "keyDoorLocked" },
    redDoor: { solid: true, keyItem: "redKey", keyName: "红色钥匙", blockedMessage: "keyDoorLocked" },
    blueDoor: { solid: true, keyItem: "blueKey", keyName: "蓝色钥匙", blockedMessage: "keyDoorLocked" },
    steelDoor: { solid: true, door: true, blockedMessage: "这扇钢门打不开，换条路走吧。" },
    specialDoor: { solid: true, door: true, blockedMessage: "这扇门打不开，得找人帮忙。" },
    specialWall: { solid: true, blockedMessage: "这面墙被封死了，无法通过。" },
    // 纯装饰块：原版撞上去没有反馈，这里默认静默；想让它说话改成文本即可
    star: { blockedMessage: "" },
    lava: { blockedMessage: "" },
    curseNet: { solid: true, blockedMessage: "blocked" },
    lavaNet: { solid: true, blockedMessage: "blocked" },
    poisonNet: { solid: true, blockedMessage: "blocked" },
    weakNet: { solid: true, blockedMessage: "blocked" },
  },
};

let current = DEFAULTS;

// 把 Data/rules.json 合并进来。只做浅合并 + 图元级合并，
// 缺失的字段一律沿用 DEFAULTS，避免半份配置把行为改坏。
export function installRules(next) {
  if (!next || typeof next !== "object") {
    return current;
  }
  const mergeMap = (base, patch) => {
    if (!patch || typeof patch !== "object") {
      return base;
    }
    const out = { ...base };
    Object.keys(patch).forEach((key) => {
      const value = patch[key];
      out[key] = value && typeof value === "object" && !Array.isArray(value)
        ? { ...(base[key] || {}), ...value }
        : value;
    });
    return out;
  };
  current = {
    blockNames: mergeMap(DEFAULTS.blockNames, next.blockNames),
    messages: mergeMap(DEFAULTS.messages, next.messages),
    terrains: mergeMap(DEFAULTS.terrains, next.terrains),
  };
  return current;
}

// 取单个图元的规则；mapRules 是地图 JSON 自带的覆盖（可省略）。
// 返回合并后的对象，未配置的图元给空对象，调用方按缺省处理。
export function terrainRule(name, mapRules) {
  if (!name) {
    return {};
  }
  const base = current.terrains[name] || {};
  const patch = (mapRules && mapRules.terrains && mapRules.terrains[name]) || null;
  return patch ? { ...base, ...patch } : base;
}

// 文案取值：value 先当 messages 的键查模板，查不到就当作原文；
// 两种情况都做 {var} 占位替换。
export function ruleText(value, vars) {
  if (value === undefined || value === null) {
    return "";
  }
  const tpl = current.messages[value] !== undefined ? current.messages[value] : value;
  if (typeof tpl !== "string") {
    return "";
  }
  return tpl.replace(/\{(\w+)\}/g, (all, key) => {
    const v = vars && vars[key];
    return v === undefined || v === null ? "" : String(v);
  });
}

// 图元中文名：blockNames 没收录的走 unknownBlock 兜底，避免提示冒出英文。
export function blockDisplayName(name) {
  if (!name) {
    return current.messages.unknownBlock || "障碍物";
  }
  return current.blockNames[name] || current.messages.unknownBlock || "障碍物";
}
