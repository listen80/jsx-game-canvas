import { toggleModal } from "../utils/modals";

export const toggleShowEnemyInfo = "toggleShowEnemyInfo";
export const toggleShowCompass = "toggleShowCompass";
export const toggleShowShopList = "toggleShowShopList";
export const toggleShowConfig = "toggleShowConfig";
export const toggleShowAbout = "toggleShowAbout";
export const toggleShowFloorInfo = "toggleShowFloorInfo";
export const toggleShowInventory = "toggleShowInventory";

export default {
  [toggleShowEnemyInfo](data, { $state, $event }) {
    toggleModal($state, $event, "showEnemyInfo");
  },
  [toggleShowCompass](data, { $state, $event }) {
    toggleModal($state, $event, "showCompass");
  },
  [toggleShowConfig](data, { $state, $event }) {
    toggleModal($state, $event, "showConfig");
  },
  [toggleShowShopList](data, { $state, $event }) {
    toggleModal($state, $event, "showShopList");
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
};
