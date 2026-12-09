import { eventVisible } from "@/utils/mapBlocks";

// 进层自动剧情：地图 JSON 里可以写 onEnter（候选数组，按 when / unless 挑一套），
// 落到该层后自动播放，不需要玩家踩格子。
// 与事件图块共用同一套 DSL 语义（if 分支递归、talk 异步续接、其余 handler 同步推进），
// 但这里没有触发图块，所以对白没有头像——台词里用「勇士：」「（……）」区分是谁在说。
// 典型用法：24 层进门就告诉玩家封印解没解开，避免他白白撞上打不过的boss。
export function runEnterEvents(bus, list, index = 0, done = null) {
  const event = list && list[index];
  if (!event) {
    done && done();
    return;
  }
  const next = () => runEnterEvents(bus, list, index + 1, done);
  if (event.type === "if") {
    const branch = bus.emit("checkSaveByStr", event.condition)
      ? event.yes
      : event.no || event.false;
    if (Array.isArray(branch) && branch.length) {
      // 分支里的对话是异步的：把 next 交给内层，等整条分支读完再续接外层
      runEnterEvents(bus, branch, 0, next);
      return;
    }
    next();
    return;
  }
  if (event.type === "talk") {
    // Talk 读完翻页会调用 next，事件链才继续往下走
    bus.emit("talk", event.data, next);
    return;
  }
  bus.emit(event.type, event.data);
  next();
}

// 从地图的 onEnter 候选里挑当前存档能看见的那一套（条件与图块共用 eventVisible）
export function pickEnterEvents(map, state) {
  const list = (map && map.onEnter) || [];
  const hit = list.find((item) => eventVisible(item, state));
  return hit && Array.isArray(hit.events) && hit.events.length ? hit.events : null;
}
