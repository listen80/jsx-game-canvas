// 数据一致性校验：地图引用、事件类型、condition 后缀、音效/商店/图集 id。
// 用法：node scripts/check-data.js（或 npm run check）
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', 'public');
const SRC = path.join(__dirname, '..', 'src');
const issues = [];
const add = (level, where, msg) => issues.push({ level, where, msg });

const readJSON = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const exists = (p) => fs.existsSync(p);

// 从事件处理器源码里收集已注册的事件名，避免硬编码清单漂移。
function collectHandlers() {
  const names = new Set();
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    fs.readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
      const p = path.join(dir, entry.name);
      if (entry.isDirectory()) return walk(p);
      if (!/\.jsx?$/.test(entry.name)) return;
      const text = fs.readFileSync(p, 'utf8');
      const patterns = [
        /const\s+\w+\s*=\s*["']([^"']+)["']/g,
        /\[([A-Za-z_$][\w$]*)\]\s*\(/g,
        /type\s*===\s*["']([^"']+)["']/g,
        /\$\.?(?:event|emit)?\.?(?:on|emit)\(["']([^"']+)["']/g,
      ];
      patterns.forEach((re) => {
        let m;
        while ((m = re.exec(text))) names.add(m[1]);
      });
    });
  };
  walk(path.join(SRC, 'Game'));
  return names;
}

function parseDat(text) {
  const rows = text.split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('//') && !l.startsWith('#'));
  const keys = rows.shift().split(',');
  return rows.map((row) => {
    const parts = row.split(',');
    const o = {};
    keys.forEach((k, i) => { if (parts[i] !== undefined && parts[i] !== '') o[k] = isNaN(parts[i]) ? parts[i] : Number(parts[i]); });
    return o;
  });
}

function walkEvents(list, visit) {
  if (!Array.isArray(list)) return;
  list.forEach((e) => {
    if (!e || typeof e !== 'object') return;
    visit(e);
    // if 的否定分支两种写法都存在：MT22 用 false、其余用 no（EventBlock 里
    // no || e.false）。漏掉 no 会让整条否定分支跳过所有校验。
    ['events', 'yes', 'no', 'false', 'then', 'else'].forEach((key) => {
      if (Array.isArray(e[key])) walkEvents(e[key], visit);
    });
    if (e.event && Array.isArray(e.event)) walkEvents(e.event, visit);
  });
}

// ---- 地图结构校验 ---------------------------------------------------------
// 通行模型与 Floor.tryMove 的实际语义对齐：墙/装饰/暗墙不可通；门、NPC、敌人、
// 道具、楼梯可通（玩家开完/打完/拿完就能过）；箭头在 reachSet 里按单向处理。
const ARROW_BY_ID = { 90: [0, -1], 91: [0, 1], 92: [-1, 0], 93: [1, 0] };
// flags.* 的约定：写入 -1 表示「已触发」，读取用 :0 判首次；数量型（items/
// money/exp/hero.*）的语义是「够扣」，:-N 才是「至少 N 个」，:0 与正数恒真。
const QUANTITY_CONTEXTS = ['items', 'money', 'exp', 'hero'];
// flags 读写登记表：写入符号与读取后缀要配对，否则条件恒真/恒假（见 main 第 5 步）
const flagWrites = Object.create(null);
const flagReads = Object.create(null);
const noteFlag = (table, name, value) => {
  (table[name] || (table[name] = new Set())).add(value);
};
const scanFlagText = (text, table) => {
  String(text || '').split('&').forEach((part) => {
    const m = /^\s*flags\.([\w$]+)\s*:\s*(-?\d+)\s*$/.exec(part);
    if (m) noteFlag(table, m[1], Number(m[2]));
  });
};

// 与引擎 isSolidBlock 对齐：钢门/花形门平时不可通，但地图里有开路事件的
// 可以按「事后可通」建模，否则会误报一批设计上可解锁的内容格。
const SOLID_TERRAINS = new Set(['steelDoor', 'specialDoor']);

function isWalkable(value, mappingById, x, y, removable) {
  if (!value) return true;
  const info = mappingById[value];
  if (!info) return false;
  if (info.type === 'terrains') {
    // 暗墙揭示后是黄墙，永远不可通；单向箭头单独在 reachSet 里判方向。
    if (/Wall$/.test(info.name) || info.name === 'darkWall') return false;
    if (SOLID_TERRAINS.has(info.name) && !removable.has(`${x},${y}`)) return false;
    // 塌方路面（rubble）：引擎里是非实心的 terrains 装饰，撞上去挡住并提示；
    // 有 removeMapBlock 拆它的（MT4 小偷用榔头修 18 层路面）算事后可通。
    if (info.name === 'rubble' && !removable.has(`${x},${y}`)) return false;
    return true;
  }
  // 星星/熔岩这类动画装饰平时不可踩；被 removeMapBlock 清掉后就是通路
  // （MT4 小偷修 MT18 路面的 (6,9)/(6,10) 就是这种）。
  if (info.type === 'animates') return removable.has(`${x},${y}`);
  return true;
}

// 收集所有「有事件能拆掉」的格子（当前层 + 跨层 removeMapBlock）。
// EventBlock 的 removeSelf/removeBlock 允许带 [x,y]，也按目标格处理。
function collectRemovable(map, mapId, removable) {
  const add = (id, x, y) => {
    if (!id || !Number.isInteger(x) || !Number.isInteger(y)) return;
    (removable[id] || (removable[id] = new Set())).add(`${x},${y}`);
  };
  const scan = (list, owner) => {
    if (!Array.isArray(list)) return;
    list.forEach((e) => {
      if (!e || typeof e !== 'object') return;
      if (e.type === 'removeBlock' && Array.isArray(e.data)) add(owner, e.data[0], e.data[1]);
      if (e.type === 'removeSelf' && Array.isArray(e.data)) add(owner, e.data[0], e.data[1]);
      if (e.type === 'removeMapBlock' && e.data && e.data.mapId && e.data.position) {
        add(e.data.mapId, e.data.position.x, e.data.position.y);
      }
      ['events', 'yes', 'no', 'false', 'then', 'else', 'event'].forEach((key) => {
        if (Array.isArray(e[key])) scan(e[key], owner);
      });
    });
  };
  (map.mapEvents || []).forEach((ev) => {
    scan(ev.events, mapId);
    // 无坐标的 removeSelf 拆的是自身格（MT10 钢门、MT18 公主门等）。
    const selfRemoval = (function hasSelf(list) {
      return Array.isArray(list) && list.some((e) =>
        e && (e.type === 'removeSelf' && !Array.isArray(e.data) ||
          ['events', 'yes', 'no', 'false', 'then', 'else', 'event'].some((k) => hasSelf(e[k]))));
    })(ev.events);
    if (selfRemoval) add(mapId, ev.x, ev.y);
  });
}

function reachSet(map, mappingById, start, arrowsOn, removable) {
  const W = map.width;
  const H = map.height;
  const empty = new Set();
  const removed = removable || empty;
  const seen = new Set([`${start.x},${start.y}`]);
  const queue = [[start.x, start.y]];
  while (queue.length) {
    const [x, y] = queue.shift();
    [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([dx, dy]) => {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) return;
      const key = `${nx},${ny}`;
      if (seen.has(key)) return;
      const value = map.mapTerrains[ny][nx];
      if (!isWalkable(value, mappingById, nx, ny, removed)) return;
      if (arrowsOn && ARROW_BY_ID[value]) {
        const dir = ARROW_BY_ID[value];
        if (dir[0] !== dx || dir[1] !== dy) return;
      }
      seen.add(key);
      queue.push([nx, ny]);
    });
  }
  return seen;
}

// 出口可能是顶层 loadMap，也可能包在 if 分支里。只扫顶层会漏掉这些出口，
// 导致死路查不出来（历史上 MT23s 花形门就曾按封印状态分流到 MT24/MT24s）。
const loadMapExits = (map) => {
  const out = [];
  (map.mapEvents || []).forEach((ev) => {
    let has = false;
    walkEvents(ev.events || [], (e) => {
      if (e && e.type === 'loadMap') has = true;
    });
    if (has) out.push(ev);
  });
  return out;
};

function checkShape(map, where) {
  const rows = map.mapTerrains || [];
  if (rows.length !== map.height) {
    add('error', where, `地形 ${rows.length} 行 ≠ height ${map.height}`);
  }
  rows.forEach((row, y) => {
    if (row.length !== map.width) {
      add('error', where, `地形第 ${y} 行 ${row.length} 列 ≠ width ${map.width}`);
    }
  });
  (map.mapEvents || []).forEach((ev) => {
    if (ev.x < 0 || ev.y < 0 || ev.x >= map.width || ev.y >= map.height) {
      add('error', where, `事件坐标 (${ev.x},${ev.y}) 超出 ${map.width}×${map.height}`);
    }
  });
}

// 出入口互通：从第一个出口出发，本层其它出口必须可达，否则是死路/单向箭头封死。
// 实心交互块（NPC/钢门/花形门）上的出口：撞上去就会触发 loadMap，
// 人物不会站到那一格，所以「相邻格可达」也算出口可达。
function interactable(reach, ev) {
  return [[0, 0], [0, -1], [0, 1], [-1, 0], [1, 0]]
    .some(([dx, dy]) => reach.has(`${ev.x + dx},${ev.y + dy}`));
}

function checkExitReach(map, where, reach) {
  const exits = loadMapExits(map);
  if (exits.length < 2) return;
  const start = exits[0];
  exits.slice(1).forEach((ev) => {
    if (!interactable(reach, ev)) {
      add('warn', `${where} (${ev.x},${ev.y})`, `出口从出口 (${start.x},${start.y}) 不可达（箭头/暗墙/漏放门可能导致卡关）`);
    }
  });
}

// 内容格（NPC / 道具）可达性：MT18 公主被无事件钢门锁死、16 层老人拿不到
// 这类问题，出口可达性查不出来。用「可解锁」的 BFS 复核，设计上刻意锁住的
// 内容（小偷/守卫怪开路）因为已在 collectRemovable 登记，不会误报。
function checkContentReach(map, where, mappingById, removable, reach) {
  (map.mapEvents || []).forEach((ev) => {
    const info = mappingById[ev.value];
    if (!info || !['npcs', 'items'].includes(info.type)) return;
    if (interactable(reach, ev)) return;
    add('error', `${where} (${ev.x},${ev.y})`, `${info.name} 从入口不可达：没有任何事件能打开通往该格的障碍`);
  });
}

// 单向箭头有效性：如果开关箭头得出的可达集完全一致，这些箭头就是纯装饰，
// 玩家看到箭头会以为有机关，实际不产生任何约束。
function checkArrows(map, where, mappingById, removable) {
  const arrows = [];
  (map.mapTerrains || []).forEach((row, y) => row.forEach((v, x) => {
    if (ARROW_BY_ID[v]) arrows.push({ x, y, v });
  }));
  if (!arrows.length) return;
  const exits = loadMapExits(map);
  const start = exits.length ? { x: exits[0].x, y: exits[0].y } : { x: 1, y: 1 };
  const without = reachSet(map, mappingById, start, false, removable);
  const withArrows = reachSet(map, mappingById, start, true, removable);
  if (without.size === withArrows.size) {
    add('warn', where, `${arrows.length} 个单向箭头对可达性无影响（纯装饰，建议移除或重摆）`);
    return;
  }
  arrows.forEach((a) => {
    if (!withArrows.has(`${a.x},${a.y}`)) {
      add('warn', `${where} (${a.x},${a.y})`, '该箭头格从入口不可进入，等价于一面墙');
    }
  });
}

// condition 表达式校验。分隔符只认 &（convertPropertyStr 按 & 切段），
// 后缀语义见 QUANTITY_CONTEXTS 注释。
function checkCondition(cond, where) {
  String(cond).split('&').forEach((partRaw) => {
    const part = partRaw.trim();
    if (!part) return;
    if (part.indexOf(',') !== -1) {
      add('error', where, `condition「${part}」用逗号分隔，解析器只认 &`);
      return;
    }
    const idx = part.indexOf(':');
    if (idx === -1) {
      add('error', where, `condition「${part}」缺少 :值 后缀`);
      return;
    }
    const target = part.slice(0, idx);
    const num = Number(part.slice(idx + 1));
    if (!Number.isFinite(num)) {
      add('error', where, `condition「${part}」的值不是数字`);
      return;
    }
    const isFlag = target.indexOf('flags.') === 0;
    // timeLimit 是引擎内建的时间条件（单位秒，语义「开局至今 ≤ N 秒」），
    // 值恒为正数，不适用下面的「数量型应写负值」规则。
    if (target === 'timeLimit') return;
    if (isFlag && num > 0) {
      add('warn', where, `condition「${part}」恒真：flags 标记应写入 :−1，判定用 :0 或 :−1`);
    }
    if (!isFlag && num >= 0) {
      add('warn', where, `condition「${part}」恒真：数量型条件应为 :−N（至少拥有 N 个）`);
    }
  });
}

function main() {
  const config = readJSON(path.join(ROOT, 'config.json'));
  const floors = config.save.floors || [];
  // 过场/结局地图不是可浏览楼层，不进 config.save.floors，但仍可被 loadMap 引用。
  const scenes = ['MT_END', 'MT_END2', 'MT_START', 'MT_MOVIE'];
  const validTargets = new Set(floors.concat(scenes));
  const handlers = collectHandlers();
  const mapping = parseDat(fs.readFileSync(path.join(ROOT, 'Data', 'mapping.dat'), 'utf8'));
  const mappingById = Object.fromEntries(mapping.map((m) => [m.id, m]));

  // 1. 楼层文件齐全
  floors.forEach((id) => {
    if (!exists(path.join(ROOT, 'Maps', `${id}.json`))) add('error', `Maps/${id}.json`, '配置引用的楼层文件不存在');
  });

  // 2. 图集表列数一致性（enemys.dat 的 special 多值列是约定例外）
  const spriteDir = path.join(ROOT, 'Sprite');
  const spriteTables = {};
  fs.readdirSync(spriteDir).filter((f) => f.endsWith('.dat')).forEach((file) => {
    const text = fs.readFileSync(path.join(spriteDir, file), 'utf8');
    const rows = text.split(/\r?\n/).filter((l) => l.trim());
    const keys = rows.shift().split(',');
    const last = keys[keys.length - 1];
    spriteTables[file.replace(/\.dat$/, '')] = parseDat(text);
    rows.forEach((row, i) => {
      const parts = row.split(',');
      if (parts.length > keys.length && last !== 'special') {
        add('warn', `Sprite/${file}:${i + 2}`, `数据 ${parts.length} 列 > 表头 ${keys.length} 列`);
      }
      // special 列允许多值（formatText 会把第 8 列之后用逗号拼回一条），
      // 但内容必须仍是「数字,数字」形式，脏值会让战斗特殊效果静默失效。
      if (last === 'special') {
        const special = parts.slice(keys.length - 1).join(',');
        if (special && !/^\d+(,\d+)*$/.test(special)) {
          add('warn', `Sprite/${file}:${i + 2}`, `special 列「${special}」不是数字列表`);
        }
      }
    });
  });
  const enemyIds = new Set(
    (spriteTables.enemys || []).concat(spriteTables.boss || []).map((row) => row.id)
  );
  const itemIds = new Set((spriteTables.items || []).map((row) => row.id));
  const bossIdByName = Object.fromEntries(
    mapping.filter((m) => m.type === 'boss').map((m) => [m.name, m.id])
  );

  // boss 图集行序是 sy 的唯一来源（EventBlock 按行下标 × FRAME_SCALE 抽帧）：
  // mapping.dat 里的 boss 顺序必须与 boss.dat 数据行一致，否则「显示的是魔龙、
  // 实际打的是血影」，且数值取自错误的行。
  mapping.filter((m) => m.type === 'boss').forEach((m, i) => {
    const row = (spriteTables.boss || [])[i];
    if (row && row.id !== m.name) {
      add('warn', 'Data/mapping.dat', `boss ${m.name}(${m.id}) 排在 boss.dat 第 ${i + 1} 行应为 ${row.id}，图集 sy 会错位`);
    }
  });

  // 3. 商店与音效资源
  (config.save.shops || []).forEach((id) => {
    if (!exists(path.join(ROOT, 'Shops', `${id}.json`))) add('error', `Shops/${id}.json`, '配置引用的商店不存在');
  });
  const soundFiles = new Set();
  const soundDir = path.join(ROOT, 'Sound');
  const walkSound = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return walkSound(p);
    soundFiles.add(e.name);
  });
  if (exists(soundDir)) walkSound(soundDir);

  // 4. 逐地图校验
  // 先全量收集可拆格：MT4 小偷会开 MT2 的花形门、修 MT18 的路面，
  // 必须跨层登记，否则 BFS 会把这些设计上可解锁的内容误判为死路。
  const removableByMap = Object.create(null);
  floors.forEach((id) => {
    const file = path.join(ROOT, 'Maps', `${id}.json`);
    if (exists(file)) collectRemovable(readJSON(file), id, removableByMap);
  });
  floors.forEach((id) => {
    const file = path.join(ROOT, 'Maps', `${id}.json`);
    if (!exists(file)) return;
    let map;
    try { map = readJSON(file); } catch (e) { add('error', `Maps/${id}.json`, `JSON 解析失败：${e.message}`); return; }
    const where = `Maps/${id}.json`;
    // 结构：行列数与 width/height 一致，事件坐标不越界
    checkShape(map, where);
    // 出入口互通 + 单向箭头是否真的产生约束 + NPC/道具内容格可达性
    const removable = removableByMap[id] || new Set();
    const exits = loadMapExits(map);
    const start = exits.length ? exits[0] : { x: 1, y: 1 };
    const reach = reachSet(map, mappingById, { x: start.x, y: start.y }, true, removable);
    checkExitReach(map, where, reach);
    checkArrows(map, where, mappingById, removable);
    checkContentReach(map, where, mappingById, removable, reach);
    (map.mapTerrains || []).forEach((row, y) => row.forEach((v, x) => {
      if (!v) return;
      const info = mappingById[v];
      if (!info) { add('error', `${where} (${x},${y})`, `地形 id ${v} 不在 mapping.dat`); return; }
      const dataFile = path.join(ROOT, 'Sprite', `${info.type}.dat`);
      if (!exists(dataFile)) { add('error', `${where} (${x},${y})`, `图集 ${info.type}.dat 不存在`); return; }
      // 暗墙/箭头刻意没有图集图素：EventBlock 走 image:null 的文字/隐形分支。
      const noSprite = ['darkWall', 'arrowUp', 'arrowDown', 'arrowLeft', 'arrowRight'];
      if (noSprite.indexOf(info.name) === -1) {
        const table = spriteTables[info.type] || [];
        if (!table.some((row2) => row2.id === info.name)) {
          add('error', `${where} (${x},${y})`, `图集 ${info.type}.dat 中没有 ${info.name}`);
        }
      }
    }));
    // 同格候选图块的展示条件（when / unless）：与 if / requireFlag 同一套 DSL，
    // 写错符号会让魔龙和血影永远只出现一个，属于静默失效，必须校验。
    (map.mapEvents || []).forEach((ev) => {
      if (ev.when) {
        checkCondition(ev.when, `${where} (${ev.x},${ev.y}) when`);
        scanFlagText(ev.when, flagReads);
      }
      if (ev.unless) {
        checkCondition(ev.unless, `${where} (${ev.x},${ev.y}) unless`);
        scanFlagText(ev.unless, flagReads);
      }
    });
    // 同格多套候选图块必须各自带 when / unless：否则两套会同时渲染，
    // blockRegistry 又是按 (mapId,x,y) 单 key 注册，后建的会把先建的盖掉，
    // 玩家看到的是随机一块、打到的是另一只怪。
    (() => {
      const groups = Object.create(null);
      (map.mapEvents || []).forEach((ev) => {
        const key = `${ev.x},${ev.y}`;
        (groups[key] = groups[key] || []).push(ev);
      });
      Object.keys(groups).forEach((key) => {
        const group = groups[key];
        if (group.length < 2) return;
        const naked = group.filter((ev) => !ev.when && !ev.unless).length;
        if (naked) {
          add('error', `${where} (${key})`, `同格 ${group.length} 个图块，其中 ${naked} 个没有 when/unless，会同时渲染`);
        }
      });
    })();
    (map.mapEvents || []).forEach((ev) => {
      walkEvents(ev.events || [], (e) => {
        if (e.type && !handlers.has(e.type) && !['if', 'playSound'].includes(e.type)) {
          add('warn', `${where} (${ev.x},${ev.y})`, `事件类型 ${e.type} 没有已注册的 handler`);
        }
        if (e.condition) {
          checkCondition(e.condition, `${where} (${ev.x},${ev.y})`);
          scanFlagText(e.condition, flagReads);
        }
        if (e.type === 'setSaveByStr' && typeof e.data === 'string') {
          scanFlagText(e.data, flagWrites);
        }
        // data 可能是数组（talk 台词），数组的 .map 是 Array.prototype.map，
        // 必须排除，否则会把函数当楼层 id 报错。
        const data = e.data && !Array.isArray(e.data) ? e.data : null;
        const target = data && (data.mapId || data.floorId);
        if (target && !validTargets.has(target)) add('error', `${where} (${ev.x},${ev.y})`, `loadMap 目标 ${target} 不存在`);
        if (e.type === 'setBlock' && e.mapId && floors.indexOf(e.mapId) === -1) {
          add('warn', `${where} (${ev.x},${ev.y})`, `setBlock 目标 ${e.mapId} 不存在（残缺支线）`);
        }
        // 实体 id 存在性：打/给不存在的敌人或道具，事件会静默跳过（enemy 找不到时
        // 直接 next()），玩家看到的是「打了没反应」。
        if (e.type === 'enemy' && typeof e.data === 'string' && !enemyIds.has(e.data)) {
          add('error', `${where} (${ev.x},${ev.y})`, `enemy 引用的怪物 ${e.data} 不在 enemys/boss.dat`);
        }
        // boss 格：事件 value 决定画哪一帧（mapping.dat 的 boss id），必须与
        // enemy 是同一种怪。魔龙 257 / 血影 258 混用会「看到 A 打到 B」。
        if (e.type === 'enemy' && bossIdByName[e.data] !== undefined && ev.value !== bossIdByName[e.data]) {
          add('error', `${where} (${ev.x},${ev.y})`, `boss ${e.data} 应使用图块 ${bossIdByName[e.data]}，当前事件 value ${ev.value}`);
        }
        if (e.type === 'getItem' && typeof e.data === 'string' && !itemIds.has(e.data)) {
          add('error', `${where} (${ev.x},${ev.y})`, `getItem 引用的道具 ${e.data} 不在 items.dat`);
        }
        if (e.type === 'requireFlag') {
          const check = typeof e.data === 'string' ? e.data : e.data && e.data.check;
          if (!check) add('warn', `${where} (${ev.x},${ev.y})`, 'requireFlag 缺少 check 条件');
          else checkCondition(check, `${where} (${ev.x},${ev.y}) requireFlag`);
        }
      });
    });
    // 音效引用：从整份 JSON 里扫 .mp3 文件名
    const text = JSON.stringify(map);
    const mp3s = text.match(/[\w/-]+\.mp3/g) || [];
    mp3s.forEach((name) => {
      if (!soundFiles.has(path.basename(name))) add('error', where, `音效 ${name} 不存在`);
    });
  });

  // 5. flags 读写配对：flags 是「够扣」语义，写入值的符号必须与读取后缀匹配，
  //    否则条件恒真/恒假而不报错（relicLost 写成 +1 时 :0 判定就永远为真）。
  //    约定：写 -1 → 读 :0 判「未触发」；写 +1 → 读 :-1 判「已触发」。
  Object.keys(flagWrites).forEach((name) => {
    const writes = flagWrites[name];
    const reads = flagReads[name];
    if (!reads || !reads.size) return;
    const signs = new Set([...writes].map((v) => (v < 0 ? 'neg' : v > 0 ? 'pos' : 'zero')));
    if (signs.has('zero')) {
      add('warn', 'Data/flags', `flags.${name} 写入 0，相当于没写；标记用 -1（+ 读 :0）或 1（+ 读 :-1）`);
      return;
    }
    if (signs.size > 1) {
      add('warn', 'Data/flags', `flags.${name} 同时被写成负数与正数，读写语义会互相冲突`);
      return;
    }
    const neg = signs.has('neg');
    // 读取后缀存的是数字（-1 或 0），比较必须同类型，否则全量误报
    const expect = neg ? 0 : -1;
    const bad = [...reads].filter((v) => v !== expect).map((v) => String(v));
    if (bad.length) {
      add('warn', 'Data/flags', `flags.${name} 写入 ${neg ? '-1' : '1'}，读取应用 :${expect}，实际出现 :${bad.join('、:')}`);
    }
  });

  const errors = issues.filter((i) => i.level === 'error');
  const warns = issues.filter((i) => i.level === 'warn');
  console.log(`[check-data] ${floors.length} 层，错误 ${errors.length}，警告 ${warns.length}`);
  issues.slice(0, 60).forEach((i) => console.log(`${i.level === 'error' ? '✗' : '!'} ${i.where} ${i.msg}`));
  if (issues.length > 60) console.log(`... 还有 ${issues.length - 60} 条`);
  process.exitCode = errors.length ? 1 : 0;
}

main();
