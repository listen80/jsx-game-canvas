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
const battle = "battle";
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

  [gotoMap](data, { $state, $loader }) {
    const mapId = getMapId(data);
    if (!mapId) {
      return;
    }
    const position = data && typeof data === "object" && data.position;
    $state.mapId = null;
    return $loader.loadMap(mapId).then((map) => {
      $state.map = map;
      if (position) {
        Object.assign($state.save.position, position);
      }
      const timer = setTimeout(() => {
        $state.mapId = mapId;
        clearTimeout(timer);
      });
    });
  },

  [gotoTitle](data, { $state }) {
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

  // 按地图坐标移除地形/事件，存档后仍然生效
  [removeBlock](key, { $state }, next) {
    if (!$state.save.mapsDestroyTerrains) {
      $state.save.mapsDestroyTerrains = {};
    }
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
