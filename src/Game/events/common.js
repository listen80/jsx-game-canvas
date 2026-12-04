import * as save from "../utils/save";

import { clone } from "../utils/object.js";
import { getBlockKey, markDestroyed } from "../utils/block.js";
import { getFloorName } from "../utils/floorName.js";
import { isBattleFailed, markBattleKilled, predictBattle, settleBattle } from "../utils/battle.js";

const getMapId = (data) =>
  typeof data === "string" ? data : data && (data.mapId || data.map);

// 存档里的声音开关在开局/读档后同步到 Audio 控制器
const applySoundSettings = ($sound, settings) => {
  if (!$sound || !settings) {
    return;
  }
  $sound.setEnabled("bgm", settings.bgm !== false);
  $sound.setEnabled("se", settings.se !== false);
};

// 打开存档弹窗之前同步抓一张当前游戏画面的缩略图。
// 若等弹窗渲染后再抓，截到的会是覆盖着半透明遮罩的画面。
const captureShot = ($render, $config) => {
  try {
    if (!$render || !$render.canvas) {
      return null;
    }
    const ratio = ($config && $config.screen && $config.screen.pixelRatio) || 32;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(8 * ratio);
    canvas.height = Math.round(4.5 * ratio);
    canvas.getContext("2d").drawImage($render.canvas, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.65);
  } catch (error) {
    return null;
  }
};

// 读档共用：用模板补齐旧存档缺失字段，并把声音开关同步到音频控制器。
// settings 是全局偏好、不随存档走，因此从独立键恢复而非用存档里的旧值覆盖。
const applyStoredSave = ($state, $config, $sound, stored) => {
  const template = clone($config.save);
  const data = stored || {};
  $state.save = Object.assign({}, template, data);
  // 浅合并会用存档里残缺的嵌套对象整体替换模板。例如旧档 hero 只有 {hp:500}
  // 时，atk/def 丢失，战斗算出 NaN 永不结束。逐字段补齐这几个核心对象。
  ["hero", "position", "items"].forEach((key) => {
    $state.save[key] = Object.assign({}, template[key] || {}, data[key] || {});
  });
  $state.save.settings = save.loadSettings($config.save.settings);
  $state.save.stats = Object.assign({}, $config.save.stats, $state.save.stats);
  if (!$state.save.stats.startedAt) {
    $state.save.stats.startedAt = Date.now();
  }
  applySoundSettings($sound, $state.save.settings);
};

export const startGame = "startGame";
export const endGame = "endGame";
export const loadGame = "loadGame";
export const saveGame = "saveGame";
export const gotoMap = "gotoMap";
export const gotoTitle = "gotoTitle";
export const openShop = "openShop";
export const closeShop = "closeShop";
export const saveToSlot = "saveToSlot";
export const loadFromSlot = "loadFromSlot";
export const clearSaveSlot = "clearSaveSlot";
export const toggleSaveSlots = "toggleSaveSlots";
export const toggleLoadSlots = "toggleLoadSlots";

const loadMap = "loadMap";
const setSave = "setSave";
const checkSave = "checkSave";
const setSaveByStr = "setSaveByStr";
const checkSaveByStr = "checkSaveByStr";
const removeBlock = "removeBlock";
const removeMapBlock = "removeMapBlock";
const battle = "battle";
const enemy = "enemy";
const closeBattle = "closeBattle";

const enemyName = (enemy) => (enemy && (enemy.cnName || enemy.name)) || "这只怪物";

// 战斗入口共用流程：战败怪物拦截 → 打不过则提示并拒绝进入 → 快速战斗直接结算。
// 返回 false 时 EventBlock 会让主角停在原地，事件链不再往下走。
const startBattle = (emit, enemy, { $state }, next) => {
  const blockKey = $state.battleBlockKey;
  if (isBattleFailed($state, blockKey)) {
    emit("message", `「${enemyName(enemy)}」曾让你战败，无法再次攻击`);
    return false;
  }

  const predict = predictBattle($state.save.hero, enemy);
  if (!predict.canWin) {
    const reason = predict.heroHit <= 0
      ? "攻击不足以破防"
      : `预计损失 ${predict.damage} 点生命，你只有 ${$state.save.hero.hp} 点`;
    emit("message", `「${enemyName(enemy)}」打不过：${reason}`);
    return false;
  }

  if ($state.save.settings && $state.save.settings.quickBattle) {
    // 快速战斗不弹面板，结算后直接续接后续事件（如 removeBlock 清掉怪物格）。
    const result = settleBattle($state, enemy, blockKey);
    if (result.win) {
      // 记击杀：普通怪靠 removeBlock 把自身格摘掉，但守门怪的事件链只移除别的格
      // （开门），自身格仍在地图上。洞察图鉴据此判定「已死亡」。
      markBattleKilled($state, blockKey, enemyName(enemy));
      // 守门怪（冥队长/红王/白王…）的 DSL 事件链只清理门与铁框，不移除自身；
      // 这里统一在胜利后摘掉怪物所在格。普通怪的链里本就有 removeBlock(自身)，
      // markDestroyed 幂等，重复执行无害。
      if (blockKey) {
        emit("removeBlock", blockKey);
      }
    }
    $state.battleBlockKey = null;
    $state.battleCallback = null;
    $state.enemy = null;
    emit("message", `快速战斗：击败${enemyName(enemy)}，获得${result.money}金币、${result.exp}经验`);
    next && next();
    return true;
  }

  $state.enemy = enemy;
  $state.battleCallback = next;
  $state.showBattle = true;
  return true;
};

export default {
  [startGame](data, { $state, $config, $sound }) {
    $state.save = clone($config.save);
    // 开新游戏沿用全局设置偏好，不重置为默认
    $state.save.settings = save.loadSettings($config.save.settings);
    $state.save.stats.startedAt = Date.now();
    applySoundSettings($sound, $state.save.settings);
    this.emit("gotoMap", $state.save.mapId);
  },

  [endGame]() {
    // 原实现 window.close() 在浏览器里无效（脚本无法关闭非脚本打开的窗口），
    // 且全项目无调用。保留出口但改为回标题，DSL 若误用也能安全收场。
    this.emit("gotoTitle");
  },

  [loadGame](data, { $state, $config, $sound }) {
    // 「继续」优先读最近存档镜像；镜像缺失时回退到最近写入的槽位，
    // 保证标题页判定「有存档」后点继续一定能载入。
    const slot = save.latestSlot();
    const stored = save.loadGame() || (slot && slot.save);
    if (!stored) {
      this.emit("message", "没有找到存档");
      return;
    }
    applyStoredSave($state, $config, $sound, stored);
    this.emit("gotoMap", $state.save.mapId);
    const floorName = getFloorName($state.save.mapId, $state.map);
    this.emit("message", `已回到${floorName}`);
  },

  [saveGame](data, { $state }) {
    save.saveGame($state.save);
    this.emit("message", "存档成功");
  },

  // 存档/读档弹窗：开存档前先截当前画面，避免截到弹窗遮罩。
  [toggleSaveSlots](data, { $state, $render, $config }) {
    $state.showSaveSlots = !$state.showSaveSlots;
    $state.showLoadSlots = false;
    if ($state.showSaveSlots) {
      $state.saveShot = captureShot($render, $config);
    }
  },

  [toggleLoadSlots](data, { $state }) {
    $state.showLoadSlots = !$state.showLoadSlots;
    $state.showSaveSlots = false;
  },

  [saveToSlot](index, { $state }) {
    if (!Number.isInteger(index) || index < 0 || index >= save.SLOT_COUNT) {
      return;
    }
    try {
      save.saveSlot(index, $state.save, $state.saveShot);
      // 同步「继续」用的最近存档，标题页行为不变
      save.saveGame($state.save);
      $state.showSaveSlots = false;
      this.emit("message", `已存入存档位 ${index + 1}`);
    } catch (error) {
      this.emit("message", "存档失败，存储空间可能已满");
    }
  },

  [loadFromSlot](index, { $state, $config, $sound }) {
    if (!Number.isInteger(index) || index < 0 || index >= save.SLOT_COUNT) {
      return;
    }
    const slot = save.loadSlot(index);
    if (!slot || !slot.save) {
      this.emit("message", `存档位 ${index + 1} 是空的`);
      return;
    }
    applyStoredSave($state, $config, $sound, slot.save);
    $state.showLoadSlots = false;
    this.emit("gotoMap", $state.save.mapId);
    this.emit("message", `已读取存档位 ${index + 1}`);
  },

  [clearSaveSlot](index, { $state }) {
    if (!Number.isInteger(index) || index < 0 || index >= save.SLOT_COUNT) {
      return;
    }
    try {
      save.clearSlot(index);
      this.emit("message", `已清除存档位 ${index + 1}`);
    } catch (error) {
      this.emit("message", "清除存档失败");
    }
  },

  [gotoMap](data, { $state, $loader, $sound }) {
    const mapId = getMapId(data);
    if (!mapId) {
      return;
    }
    // 换层先停掉上一层残留的 BGM/音效，避免新旧声音叠加。
    // 放在这里统一处理，而不是依赖各场景 onDestroy 里各自 pause：
    // Sound 的 canplay 回调异步触发，组件销毁时的 pause 可能被随后回调覆盖。
    $sound && $sound.stopAll();
    // 换层竞态：快速连续换层时，旧层请求晚到仍会把 $state.map 写成旧地图。
    // Loader 的 request token 只保护资源桶写入，调用方仍需自行丢弃过期回调。
    const token = ($state.gotoToken || 0) + 1;
    $state.gotoToken = token;
    const position = data && typeof data === "object" && data.position;
    return $loader.loadMap(mapId).then((map) => {
      if (token !== $state.gotoToken) {
        return; // 已有更新的换层请求，丢弃这次晚到的旧层数据
      }
      $state.map = map;
      // 同步存档层号：否则存档永远停留在初始 MT1，读档会回错层
      $state.save.mapId = mapId;
      // 同步换层，不再先置 null 再 setTimeout：过渡帧里 EventBlock 曾按旧 mapId
      // 注册到 blockRegistry，残留的错位块会让点按交互指向上一层。
      // 用递增 epoch 配合 <Window key> 强制重建，同层重进也能刷新场景。
      $state.mapEpoch = ($state.mapEpoch || 0) + 1;
      $state.mapId = mapId;
      // 旧层注册的图块一并清空，避免按旧 key 摸到上一层的块
      $state.blockRegistry = Object.create(null);
      const stats = $state.save.stats;
      if (stats && Array.isArray(stats.visited) && !stats.visited.includes(mapId)) {
        stats.visited.push(mapId);
      }
      // BGM 统一由换层入口管理：上面 stopAll 停掉旧声，这里播目标层的 BGM。
      // 不再由 Floor/ScrollText 各自播放，避免组件复用导致漏播或旧声复活。
      if (map && map.bgm && $sound) {
        $sound.play("bgm", map.bgm);
      }
      if (position) {
        // 损坏存档里 position 可能是 null，Object.assign 会抛异常打断整条换层链。
        if (!$state.save.position || typeof $state.save.position !== "object") {
          $state.save.position = {};
        }
        Object.assign($state.save.position, position);
      }
    })
    .catch(() => {
      // 过期请求的失败不再打扰玩家（新层可能已成功加载）
      if (token !== $state.gotoToken) {
        return;
      }
      // Loader 已经打印了具体错误；这里给玩家一个可见反馈，
      // 并消化 Promise 避免 unhandled rejection 把控制台刷红。
      this.emit("message", "地图加载失败，请稍后重试");
    });
  },

  [gotoTitle](data, { $state, $sound }) {
    $sound && $sound.stopAll();
    $state.mapId = null;
    $state.battleBlockKey = null;
    // 回到标题必须清空所有弹窗：不同来源触发 gotoTitle（关于弹窗的返回标题、
    // 通关回标题等）如果各自清理，很容易漏掉某个面板，让弹窗残留在标题页上。
    $state.showAbout = false;
    $state.showConfig = false;
    $state.showEnemyInfo = false;
    $state.showCompass = false;
    $state.showShopList = false;
    $state.showSaveSlots = false;
    $state.showLoadSlots = false;
    $state.showInventory = false;
    $state.showFloorInfo = false;
    $state.shopId = null;
    $state.showBattle = false;
  },

  [openShop](shopId, { $state, $loader }) {
    return $loader.loadShop(shopId).then(() => {
      $state.shopId = shopId;
    });
  },
  [closeShop](data, { $state }) {
    $state.shopId = null;
  },

  // 地图事件 DSL 用到的处理器
  [loadMap](data, mixin, next) {
    return this.emit("gotoMap", data, next);
  },

  [setSave](data, { $state }, next) {
    save.setSave($state, data);
    next && next();
  },

  [checkSave](data, { $state }) {
    return save.checkSave($state, data);
  },

  [setSaveByStr](data, { $state }, next) {
    save.setSaveByStr($state, data);
    next && next();
  },

  [checkSaveByStr](data, { $state }) {
    return save.checkSaveByStr($state, data);
  },

  // 按地图坐标移除地形/事件，存档后仍然生效。
  // 地图 DSL 里的 removeBlock data 是 [x,y] 数组（如 MT2 战士守门），
  // 而 EventBlock 内建事件传的是 "mapId,x,y" 字符串，两种都要兼容。
  [removeBlock](key, { $state }, next) {
    const realKey = Array.isArray(key)
      ? getBlockKey($state.mapId || $state.save.mapId, key[0], key[1])
      : key;
    markDestroyed($state, realKey, next);
  },

  // 地图 DSL 的 enemy 事件：data 是敌人 id 字符串（如 "yellowKnight"），
  // 需从图集取完整敌人数据再走 battle，并接上后续事件链（如守门战士清掉两扇门）。
  [enemy](data, { $state, $loader }, next) {
    const enemies = $loader.getResource("sprites").enemys;
    const enemyData = typeof data === "string" ? enemies[data] : data;
    if (!enemyData) {
      next && next();
      return;
    }
    return startBattle(this.emit.bind(this), clone(enemyData), { $state }, next);
  },

  // DSL：移除另一张地图上的图块，如 MT4 小偷剧情开 MT2 的门 / 修 MT18 的路
  [removeMapBlock](data, { $state }, next) {
    if (!data || !data.mapId || !data.position) {
      next && next();
      return;
    }
    markDestroyed(
      $state,
      getBlockKey(data.mapId, data.position.x, data.position.y),
      next
    );
  },

  // 战斗：enemy 是地图上的敌人数据，next 是战斗结束后的回调
  [battle](enemy, { $state }, next) {
    return startBattle(this.emit.bind(this), enemy, { $state }, next);
  },

  [closeBattle](data, { $state }) {
    $state.showBattle = false;
    $state.enemy = null;
    $state.battleCallback = null;
    $state.battleBlockKey = null;
  },
};
