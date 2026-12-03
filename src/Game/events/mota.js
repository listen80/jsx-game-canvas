export const toggleShowEnemyInfo = "toggleShowEnemyInfo";
export const toggleShowCompass = "toggleShowCompass";
export const toggleShowShopList = "toggleShowShopList";
export const toggleShowConfig = "toggleShowConfig";
export const toggleShowAbout = "toggleShowAbout";
export const toggleShowFloorInfo = "toggleShowFloorInfo";
export const toggleShowInventory = "toggleShowInventory";

export default {
  [toggleShowEnemyInfo](data, { $state }) {
    $state.showEnemyInfo = !$state.showEnemyInfo;
  },
  [toggleShowCompass](data, { $state }) {
    $state.showCompass = !$state.showCompass;
  },
  [toggleShowConfig](data, { $state }) {
    $state.showConfig = !$state.showConfig;
  },
  [toggleShowShopList](data, { $state }) {
    $state.showShopList = !$state.showShopList;
  },
  [toggleShowAbout](data, { $state }) {
    $state.showAbout = !$state.showAbout;
  },
  [toggleShowFloorInfo](data, { $state }) {
    $state.showFloorInfo = !$state.showFloorInfo;
  },
  [toggleShowInventory](data, { $state }) {
    $state.showInventory = !$state.showInventory;
  },

};
