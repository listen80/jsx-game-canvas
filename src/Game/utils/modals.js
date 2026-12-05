import { MODAL_FLAGS } from "./keyboard";

// 弹窗互斥：打开任何一个面板前先关掉其余面板（含商店），
// 避免多个 Modal 叠加导致遮罩/按钮互相吞点击。
export function closeAllModals($state, $event) {
  MODAL_FLAGS.forEach((flag) => {
    $state[flag] = false;
  });
  if ($state.shopId && $event) {
    $event.emit("closeShop");
  }
}

// 是否有任一面板开着（商店不计入：它由 shopId 单独表示）。
// 异步打开商店/读档时用来判断"加载期间用户是否抢先开了面板"。
export function anyModalOpen($state) {
  return MODAL_FLAGS.some((flag) => $state[flag]);
}

// 统一的 toggle：同一面板再次点击仍然关闭。
// 开关面板本身不发音效——constants.mp3 留给「拾取特殊道具」，
// 满屏面板开合都响会盖住拾取/战斗反馈。
export function toggleModal($state, $event, flag) {
  const opening = !$state[flag];
  closeAllModals($state, $event);
  $state[flag] = opening;
  return opening;
}
