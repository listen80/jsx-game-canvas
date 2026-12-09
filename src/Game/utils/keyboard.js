// 键盘控制：方向键/WASD 逐格移动，Enter/空格 朝面前交互；弹窗打开时地图冻结，
// 方向键/回车在弹窗的 Select 上导航；Esc 关闭弹窗（无弹窗时打开关于）。
// 处理器由 Game 根 view 的 onKeyDown 调用，走引擎事件派发链；不再单独挂
// window 监听，避免引擎与游戏各一套全局键盘监听。
import { PANEL_FLAGS, anyPanelOpen } from "@/utils/modals";

// 可关闭面板标志位：单一来源在 utils/modals.js，这里保留 MODAL_FLAGS 旧名导出。
export const MODAL_FLAGS = PANEL_FLAGS;

// 方向键（e.code），值 = [dx, dy]；仅保留方向键，不再映射 WASD。
const KEY_DIRS = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};

// 右侧操作栏快捷键：数字 1–9 与操作栏条目顺序一一对应。
const SHORTCUT_EVENTS = {
  Digit1: "toggleShowAbout",
  Digit2: "toggleShowFloorInfo",
  Digit3: "toggleShowEnemyInfo",
  Digit4: "toggleShowCompass",
  Digit5: "toggleShowShopList",
  Digit6: "toggleShowInventory",
  Digit7: "toggleLoadSlots",
  Digit8: "toggleSaveSlots",
  Digit9: "toggleShowConfig",
};

// 朝向编码（与 Hero 图集 sy 一致）：0=下 1=左 2=右 3=上
const FACING_DIRS = [
  [0, 1],
  [-1, 0],
  [1, 0],
  [0, -1],
];

const INTERACT_KEYS = { Enter: true, NumpadEnter: true, Space: true, KeyJ: true };
const CANCEL_KEYS = { Escape: true, KeyX: true };

export function handleKeyDown(e, { $state, $event }) {
  // 导入存档等 DOM 输入框聚焦时不抢按键
  const tag = e.target && e.target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA") {
    return;
  }
  // 输入法组合中（拼音候选未上屏）的按键不算游戏输入
  if (e.isComposing) {
    return;
  }
  // 带 Ctrl/Cmd/Alt 的是浏览器快捷键，不是游戏操作：不过滤会让 Ctrl+S
  // 触发「向下走一格」，preventDefault 还会顺手吃掉浏览器的保存/刷新。
  // Shift 不拦——Shift+方向键语义与方向键一致。
  if (e.ctrlKey || e.metaKey || e.altKey) {
    return;
  }
  const code = e.code;
  const dir = KEY_DIRS[code];
  const floor = $state.floorRef;

  // 标题页没有 Floor，方向键/回车交给标题菜单（选择 + 确认）。
  // 放在 dir 判断之前，否则方向键会被当成「走一格」但没地图可走，静默吞掉。
  if (!floor && !$state.mapId && $state.titleRef) {
    if (code === "ArrowUp") {
      e.preventDefault();
      $state.titleRef.moveSelection(-1);
      return;
    }
    if (code === "ArrowDown") {
      e.preventDefault();
      $state.titleRef.moveSelection(1);
      return;
    }
    if (INTERACT_KEYS[code]) {
      e.preventDefault();
      $state.titleRef.confirm();
      return;
    }
  }

  // 对话中：空格/回车翻页，Esc/X 跳过整段（与右键等价）。
  // 对话期间地图是冻结的，这些键不会和移动/交互抢语义。
  if ($state.talking) {
    if (INTERACT_KEYS[code]) {
      e.preventDefault();
      $state.talkRef && $state.talkRef.onClick();
      return;
    }
    if (CANCEL_KEYS[code]) {
      e.preventDefault();
      $state.talkRef && $state.talkRef.onSkip();
      return;
    }
  }

  // 弹窗（商店/各面板）打开时地图冻结：方向键/回车交给弹窗里的 Select 导航，
  // 不再驱动勇士走动。战斗面板除外——战斗必须先结算，键盘不插手。
  const modalOpen = !$state.showBattle && !!(floor && floor.modalOpen());
  const modalSelect = $state.modalSelectRef;
  const battleRef = $state.battleRef;

  if (dir) {
    if (modalOpen) {
      // 商店/罗盘选项是列表：↑/↓ 纵向切换，←/→ 在罗盘网格里横向切换。
      let delta = 0;
      if (code === "ArrowUp") delta = -1;
      else if (code === "ArrowDown") delta = 1;
      if (modalSelect) {
        e.preventDefault();
        modalSelect.moveSelection(delta, code);
      }
      return;
    }
    // 移动：Floor.tryMove 入口已按 modalOpen 兜底拦截
    e.preventDefault();
    if (floor) {
      floor.tryMove(dir[0], dir[1]);
    }
    return;
  }

  if (CANCEL_KEYS[code]) {
    // 战斗进行中不响应；战斗出结果页后，Esc/X 等价点击「返回」关闭结算弹窗。
    if ($state.showBattle) {
      if (battleRef && battleRef.battleMsg) {
        e.preventDefault();
        battleRef.onClick();
      }
      return;
    }
    if ($state.shopId) {
      e.preventDefault();
      $event.emit("closeShop");
      return;
    }
    const open = MODAL_FLAGS.find((flag) => $state[flag]);
    if (open) {
      e.preventDefault();
      $state[open] = false;
      return;
    }
    // 没有任何弹窗时：Esc 打开「关于魔塔」；X 保持纯取消语义，标题页不弹
    if (code === "Escape" && floor) {
      e.preventDefault();
      $event.emit("toggleShowAbout");
    }
  }

  if (INTERACT_KEYS[code]) {
    // 战斗结果页：空格/回车等价点击「返回」关闭结算弹窗。
    if ($state.showBattle) {
      if (battleRef && battleRef.battleMsg) {
        e.preventDefault();
        battleRef.onClick();
      }
      return;
    }
    // 弹窗打开时：回车/空格确认当前选中的购买项，不再朝面前走一步。
    if (modalOpen) {
      e.preventDefault();
      if (modalSelect) {
        modalSelect.confirm();
      }
      return;
    }
    e.preventDefault();
    if (!floor || floor.modalOpen()) {
      return;
    }
    // 朝面前一格走一步：面前是 NPC/门/怪时 tryMove 会触发对应交互，
    // 空地则正常走一格（经典魔塔的"确认键"语义）
    const pos = $state.save && $state.save.position;
    const facing = FACING_DIRS[pos.sy] || [0, 1];
    floor.tryMove(facing[0], facing[1]);
  }

  // 右侧操作栏快捷键：仅在地图空闲（无对话/战斗/商店/面板）时响应，避免与弹窗导航抢键。
  const shortcut = SHORTCUT_EVENTS[code];
  if (
    shortcut &&
    floor &&
    !$state.talking &&
    !$state.showBattle &&
    !$state.shopId &&
    !anyPanelOpen($state)
  ) {
    e.preventDefault();
    $event.emit(shortcut);
  }
}
