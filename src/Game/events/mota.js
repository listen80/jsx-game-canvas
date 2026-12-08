import { toggleModal } from "../utils/modals";
import { hasAbility, hasShops, LOCK_MESSAGES } from "../utils/unlock";

export const toggleShowEnemyInfo = "toggleShowEnemyInfo";
export const toggleShowCompass = "toggleShowCompass";
export const toggleShowShopList = "toggleShowShopList";
export const toggleShowConfig = "toggleShowConfig";
export const toggleShowAbout = "toggleShowAbout";
export const toggleShowFloorInfo = "toggleShowFloorInfo";
export const toggleShowInventory = "toggleShowInventory";
export const toggleShowEnemyCodex = "toggleShowEnemyCodex";
export const toggleShowItemCodex = "toggleShowItemCodex";

// 带解锁条件的面板：没解锁时只弹提示、不打开。
// 已经开着的照常关闭——否则玩家会被自己打开的弹窗困住（按钮变成提示音）。
const toggleUnlocked = ($state, $event, flag, unlocked, message) => {
  if (!$state[flag] && !unlocked) {
    $event && $event.emit("message", message);
    return false;
  }
  return toggleModal($state, $event, flag);
};

export default {
  // 洞察要圣光徽（dev 模式免道具）
  [toggleShowEnemyInfo](data, { $state, $event }) {
    toggleUnlocked($state, $event, "showEnemyInfo", hasAbility($state, "book"), LOCK_MESSAGES.insight);
  },
  // 罗盘要风之罗盘（dev 模式免道具）
  [toggleShowCompass](data, { $state, $event }) {
    toggleUnlocked($state, $event, "showCompass", hasAbility($state, "compass"), LOCK_MESSAGES.compass);
  },
  [toggleShowConfig](data, { $state, $event }) {
    toggleModal($state, $event, "showConfig");
  },
  // 商店要进过（对话过）任意一家店
  [toggleShowShopList](data, { $state, $event }) {
    toggleUnlocked($state, $event, "showShopList", hasShops($state), LOCK_MESSAGES.shop);
  },
  [toggleShowAbout](data, { $state, $event }) {
    toggleModal($state, $event, "showAbout");
  },
  [toggleShowFloorInfo](data, { $state, $event }) {
    toggleModal($state, $event, "showFloorInfo");
  },
  [toggleShowInventory](data, { $state, $event }) {
    toggleModal($state, $event, "showInventory");
  },
  // 全塔怪物图鉴：从洞察面板内进入，与本层怪物情报互斥。
  [toggleShowEnemyCodex](data, { $state, $event }) {
    toggleModal($state, $event, "showEnemyCodex");
  },
  // 全量物品图鉴：从随身物品面板内进入。
  [toggleShowItemCodex](data, { $state, $event }) {
    toggleModal($state, $event, "showItemCodex");
  },
};
