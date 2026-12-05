// 录像回放：输入序列存在独立 localStorage 键，不随存档走。
// 引擎负责按帧记录/注入，这里只管按钮入口、持久化、起点快照与校验。
//
// 回放的确定性来自「同一存档 + 同一输入序列」：录制时把当时的存档一起存下来，
// 回放前自动恢复，玩家不再需要自己翻读档弹窗挑对档位（挑错了会复现出完全
// 不同的流程，看起来像录像坏了）。旧版录像（v1）没有快照，退化为手动读档。
const RECORDING_KEY = "gameRecording";

// 录制期间暂存的起点快照，stopRecording 时写进存储。
let pendingSnapshot = null;

function getStream() {
  return window.mota && window.mota.$eventStream;
}

function getState() {
  return window.mota && window.mota.$state;
}

function cloneSave(save) {
  try {
    return JSON.parse(JSON.stringify(save));
  } catch (e) {
    return null;
  }
}

export function isRecording() {
  const stream = getStream();
  return !!(stream && stream.isRecording());
}

export function isReplaying() {
  const stream = getStream();
  return !!(stream && stream.isReplaying());
}

export function hasRecording() {
  try {
    const raw = localStorage.getItem(RECORDING_KEY);
    if (!raw) {
      return false;
    }
    const data = JSON.parse(raw);
    return !!(data && Array.isArray(data.events) && data.events.length);
  } catch (e) {
    return false;
  }
}

// 起点图块就绪后再注入输入：换层是异步加载，立刻开始回放会把按键打到旧场景。
// 用 replayReady 标记（由 restoreSnapshot 在 gotoMap 落地后置位）而不是
// 「floorRef 是否存在」——同层恢复时旧 Floor 还没销毁，存在不等于就绪。
function whenReplayReady(cb, tries = 240) {
  const state = getState();
  if (!state || state.replayReady || tries <= 0) {
    cb();
    return;
  }
  const next = () => whenReplayReady(cb, tries - 1);
  if (typeof requestAnimationFrame === "function") {
    requestAnimationFrame(next);
  } else {
    setTimeout(next, 16);
  }
}

export function startRecording($event, $state) {
  const stream = getStream();
  if (!stream) {
    return;
  }
  if (stream.startRecording()) {
    const state = $state || getState();
    const save = state && state.save ? cloneSave(state.save) : null;
    pendingSnapshot = save ? { mapId: state.mapId || save.mapId, save } : null;
    $event.emit("message", "录像开始：接下来每一步操作都会被记录");
    if (!pendingSnapshot) {
      $event.emit("message", "（未能抓取起点存档，回放时需要手动读档到相同状态）");
    }
  }
}

export function stopRecording($event) {
  const stream = getStream();
  if (!stream || !stream.isRecording()) {
    $event.emit("message", "当前没有正在进行的录像");
    return;
  }
  const events = stream.stopRecording();
  if (!events.length) {
    pendingSnapshot = null;
    $event.emit("message", "录像为空，未保存");
    return;
  }
  try {
    localStorage.setItem(
      RECORDING_KEY,
      JSON.stringify({ v: 2, savedAt: Date.now(), snap: pendingSnapshot, events })
    );
    $event.emit("message", `录像已保存：${events.length} 步操作`);
  } catch (e) {
    $event.emit("message", "录像保存失败：本地存储不可用");
  }
  pendingSnapshot = null;
}

export function playRecording($event) {
  const stream = getStream();
  if (!stream) {
    return;
  }
  if (stream.isRecording()) {
    $event.emit("message", "请先停止并保存当前录像");
    return;
  }
  if (stream.isReplaying()) {
    $event.emit("message", "录像正在回放中");
    return;
  }
  let data;
  try {
    data = JSON.parse(localStorage.getItem(RECORDING_KEY) || "null");
  } catch (e) {
    data = null;
  }
  const events = data && data.events;
  if (!Array.isArray(events) || !events.length || !events.every((e) => e && typeof e.t === "string" && typeof e.f === "number")) {
    $event.emit("message", "没有可回放的录像");
    return;
  }

  const begin = () => {
    if (stream.startReplay(events, () => $event.emit("message", "录像回放结束"))) {
      $event.emit("message", `开始回放：${events.length} 步操作`);
    }
  };

  const snap = data && data.snap;
  if (!snap || !snap.save) {
    // v1 录像：没有起点存档，只能提示玩家自己对齐状态
    $event.emit("message", "这是旧版录像（无起点存档），请自行读档到录制时的状态");
    begin();
    return;
  }
  const state = getState();
  if (!state) {
    $event.emit("message", "游戏尚未就绪，无法回放");
    return;
  }
  // 先恢复录制起点，再等该层图块就绪，最后才注入输入
  state.replayReady = false;
  $event.emit("restoreSnapshot", snap);
  whenReplayReady(begin);
}
