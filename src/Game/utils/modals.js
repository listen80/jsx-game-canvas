// 弹窗状态的单一来源：哪些面板标志位、商店/战斗/对话算不算模态层，
// 统一在这里定义，Floor（冻结移动）、keyboard（Esc 关闭互斥）、Msg（提示锚点）
// 都从这里派生，避免各处各列一份清单、新增面板时漏改某处造成规则漂移。

// 可开关面板的状态标志位。商店由 shopId 单独表示、战斗由 showBattle 表示、
// 对话由 talking 表示，三者不进这个数组。
export const PANEL_FLAGS = [
  "showShopList",
  "showEnemyInfo",
  "showCompass",
  "showConfig",
  "showSaveSlots",
  "showLoadSlots",
  "showAbout",
  "showFloorInfo",
  "showInventory",
  "showEnemyCodex",
  "showItemCodex",
];

// 任一纯面板打开（不含商店/战斗/对话）。
export function anyPanelOpen($state) {
  return PANEL_FLAGS.some((flag) => $state[flag]);
}

// 旧名保留：互斥/异步打开判定沿用，等价于 anyPanelOpen。
export const anyModalOpen = anyPanelOpen;

// 对话 / 战斗 / 商店 / 任一面板：地图冻结、方向键与确认键都不驱动勇士走动。
export function modalBlocksMove($state) {
  const s = $state || {};
  return !!(s.talking || s.showBattle || s.shopId || anyPanelOpen(s));
}

// 任一模态层（商店/战斗/面板）打开：提示条改贴屏幕顶部窄条，避免压住面板内容。
export function anyModalLayerOpen($state) {
  const s = $state || {};
  return !!(s.shopId || s.showBattle || anyPanelOpen(s));
}

// 弹窗互斥：打开任何一个面板前先关掉其余面板（含商店），
// 避免多个 Modal 叠加导致遮罩/按钮互相吞点击。
export function closeAllModals($state, $event) {
  PANEL_FLAGS.forEach((flag) => {
    $state[flag] = false;
  });
  if ($state.shopId && $event) {
    $event.emit("closeShop");
  }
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

// 点是否落在面板矩形之外。
// 命中框取的是节点 rect，个别「右对齐数值」文字框比面板宽、会伸到面板右侧，
// 于是点旁边的侧栏/留白时命中的是面板内的文字节点，被当成「点在面板里」吞掉，
// 弹窗关不掉。各面板根节点都是居中（align/verticalAlign: center），
// 这里按面板真实尺寸复算矩形，超出就按「点空白」处理。
export function isOutsidePanel(e, screen, size) {
  if (!e || typeof e.canvasX !== "number" || typeof e.canvasY !== "number") {
    return false;
  }
  if (!screen || !size) {
    return false;
  }
  const ratio = screen.pixelRatio || 32;
  const width = size.width * ratio;
  const height = size.height * ratio;
  const left = (screen.width * ratio - width) / 2;
  const top = (screen.height * ratio - height) / 2;
  return (
    e.canvasX < left ||
    e.canvasX >= left + width ||
    e.canvasY < top ||
    e.canvasY >= top + height
  );
}
