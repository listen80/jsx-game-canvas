import * as save from "../utils/save";

import { clone } from "../utils/object.js";

const getMapId = (data) =>
  typeof data === "string" ? data : data && (data.mapId || data.map);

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
  [startGame](data, { $state, $config }) {
    $state.save = clone($config.save);
    this.emit("gotoMap", $state.save.mapId);
  },

  [endGame](data, { $state, $config }) {
    window.close();
  },

  [loadGame](data, { $state, $config }) {
    $state.save = Object.assign(clone($config.save), save.loadGame());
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
    $state.mapId = null;
    return $loader.loadMap(mapId).then((map) => {
      $state.map = map;
      // 同步存档层号：否则存档永远停留在初始 MT1，读档会回错层
      $state.save.mapId = mapId;
      // BGM 统一由换层入口管理：上面 stopAll 停掉旧声，这里播目标层的 BGM。
      // 不再由 Floor/ScrollText 各自播放，避免组件复用导致漏播或旧声复活。
      if (map && map.bgm && $sound) {
        $sound.play("bgm", map.bgm);
      }
      if (position) {
        Object.assign($state.save.position, position);
      }
      const timer = setTimeout(() => {
        $state.mapId = mapId;
        clearTimeout(timer);
      });
    });
  },

  [gotoTitle](data, { $state, $sound }) {
    $sound && $sound.stopAll();
    $state.mapId = null;
  },

  [openShop](shopId, { $state, $loader }) {
    return $loader.loadShop(shopId).then((map) => {
      $state.shopId = shopId;
    });
  },
  [closeShop](shopId, { $state, $loader }) {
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
    if (!$state.save.mapsDestroyTerrains) {
      $state.save.mapsDestroyTerrains = {};
    }
    let realKey = key;
    if (Array.isArray(key)) {
      realKey = [$state.mapId || $state.save.mapId, key[0], key[1]].join(",");
    }
    if (realKey != null) {
      $state.save.mapsDestroyTerrains[realKey] = true;
    }
    next && next();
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
    if (!$state.save.mapsDestroyTerrains) {
      $state.save.mapsDestroyTerrains = {};
    }
    const key = [data.mapId, data.position.x, data.position.y].join(",");
    $state.save.mapsDestroyTerrains[key] = true;
    next && next();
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
