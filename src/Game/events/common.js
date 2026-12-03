import * as save from "../utils/save";

import { clone } from "../utils/object.js";
import { getBlockKey, markDestroyed } from "../utils/block.js";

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

export const startGame = "startGame";
export const endGame = "endGame";
export const loadGame = "loadGame";
export const saveGame = "saveGame";
export const gotoMap = "gotoMap";
export const gotoTitle = "gotoTitle";
export const openShop = "openShop";
export const closeShop = "closeShop";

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

export default {
  [startGame](data, { $state, $config, $sound }) {
    $state.save = clone($config.save);
    $state.save.stats.startedAt = Date.now();
    applySoundSettings($sound, $state.save.settings);
    this.emit("gotoMap", $state.save.mapId);
  },

  [endGame]() {
    window.close();
  },

  [loadGame](data, { $state, $config, $sound }) {
    const stored = save.loadGame();
    if (!stored) {
      this.emit("message", "没有找到存档");
      return;
    }
    $state.save = Object.assign(clone($config.save), stored);
    // 兼容旧存档：缺字段时由模板补齐
    $state.save.settings = Object.assign({}, $config.save.settings, $state.save.settings);
    $state.save.stats = Object.assign({}, $config.save.stats, $state.save.stats);
    if (!$state.save.stats.startedAt) {
      $state.save.stats.startedAt = Date.now();
    }
    applySoundSettings($sound, $state.save.settings);
    this.emit("gotoMap", $state.save.mapId);
    this.emit("message", "到" + $state.save.mapId + "成功");
  },

  [saveGame](data, { $state }) {
    save.saveGame($state.save);
    this.emit("message", "存档成功");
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
    const position = data && typeof data === "object" && data.position;
    return $loader.loadMap(mapId).then((map) => {
      $state.map = map;
      // 同步存档层号：否则存档永远停留在初始 MT1，读档会回错层
      $state.save.mapId = mapId;
      // 同步换层，不再先置 null 再 setTimeout：过渡帧里 EventBlock 曾按旧 mapId
      // 注册到 blockRegistry，残留的错位块会让摇杆交互指向上一层。
      // 用递增 epoch 配合 <Window key> 强制重建，同层重进也能刷新场景。
      $state.mapEpoch = ($state.mapEpoch || 0) + 1;
      $state.mapId = mapId;
      // 旧层注册的图块一并清空，避免摇杆按旧 key 摸到上一层的块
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
        Object.assign($state.save.position, position);
      }
    })
    .catch(() => {
      // Loader 已经打印了具体错误；这里给玩家一个可见反馈，
      // 并消化 Promise 避免 unhandled rejection 把控制台刷红。
      this.emit("message", "地图加载失败，请稍后重试");
    });
  },

  [gotoTitle](data, { $state, $sound }) {
    $sound && $sound.stopAll();
    $state.mapId = null;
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
    $state.enemy = clone(enemyData);
    $state.battleCallback = next || null;
    $state.showBattle = true;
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
    $state.enemy = enemy;
    $state.battleCallback = next;
    $state.showBattle = true;
  },

  [closeBattle](data, { $state }) {
    $state.showBattle = false;
    $state.enemy = null;
    $state.battleCallback = null;
  },
};
