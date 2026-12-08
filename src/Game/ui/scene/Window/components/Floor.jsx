import EventBlock from "@/ui/event/EventBlock";
import Hero from "@/ui/event/Hero";

import { findPath } from "@/utils/physics";
import { getBlockKey, isSolidBlock, isDarkWallBlock, arrowDirOf, blockName } from "@/utils/block";
import { ruleText, terrainRule } from "@/utils/rules";
import { eventVisible } from "@/utils/mapBlocks";

// 每格行走补间默认时长（毫秒），可在设置面板里调整。逻辑坐标 save.position
// 始终是整数格，heroView 是渲染用的浮点坐标，补间期间两者分离，避免碰撞/存档读到半个格子。
const DEFAULT_STEP_MS = 140;

// 踩点提示的冷却（毫秒）：同一格反复踩过时不刷屏，但玩家真回来找线索还能再看到一次。
// 不做「永久只看一次」——那种写法要求往存档里塞标记，读旧档又会丢，且玩家第一次
// 走得太快没看清就永远错过了。
const HINT_COOLDOWN_MS = 6000;

// smoothstep 缓动：起步和落格都慢一点，中段快，比线性插值更像走路
const easeStep = (p) => p * p * (3 - 2 * p);

export default {
  name: "Floor",
  onCreate() {
    this.position = { x: 5, y: 0 };
    this.mapContainerProps = {
      position: this.position,
      size: {
        width: 13,
        height: 13,
      },
      // 引擎据此在这个容器内部绘制粒子与光照暗角：坐标与图块同系，
      // 且被后渲染的对话/弹窗/消息层正常遮挡（弹窗不再被压暗）。
      particleLayer: true,
      lightLayer: true,
    };
    const { mapId } = this.$state;
    this.mapJSON = this.$loader.getResource("maps")[mapId];

    // 换层清掉上一层残留粒子：它们存的是上一张图的格坐标，
    // 直接带过来会在新图同一格凭空闪一下。
    if (this.$render && this.$render.particles) {
      this.$render.particles.clear();
    }

    this.mapsDestroyTerrains =
      this.$state.save.mapsDestroyTerrains ||
      (this.$state.save.mapsDestroyTerrains = {});

    this.mapTerrainsData = this.getMapTerrainsDataX();
    this.mapEventsData = this.getMapEventsDataX();

    // 换层楼梯格（含被 requireFlag 挡住的楼梯）：地形值往往是 0，只看地形的话
    // BFS 会把它们当空地，最短路径顺着走上去就换层了。这里单独记一份坐标集合，
    // 寻路时当障碍绕开；终点格由 findPath 单独放行，所以直接点楼梯照样能换层。
    this.stairKeys = new Set(
      (this.mapJSON.mapEvents || [])
        .filter((item) => (item.events || []).some((ev) => ev.type === "loadMap" || (ev.data && ev.data.mapId)))
        .map((item) => this.getKey(mapId, item.x, item.y))
    );

    // 换层后同步渲染坐标，清掉上一层的行走状态
    const pos = this.$state.save.position;
    this.$state.heroView = { x: pos.x, y: pos.y };
    this.$state.heroFrame = 0;
    this.tween = null;
    this.path = [];
    this.pendingInteract = null;

    // 图块点击通过 floorRef 交回本层统一寻路（先走过去，再触发事件）
    this.$state.floorRef = this;
  },

  onDestroy() {
    if (this.$state.floorRef === this) {
      this.$state.floorRef = null;
    }
  },

  // 屏幕提示，带节流避免连续撞墙时刷屏
  tip(msg) {
    // 空文案 = 该图元在规则表里配成静默，直接不弹（也别播失败音效）
    if (!msg) {
      return;
    }
    const now = Date.now();
    if (now - (this.lastTipTime || 0) < 800) {
      return;
    }
    this.lastTipTime = now;
    // 失败/受阻统一音效：与商店"条件不足"共用 sell.mp3
    this.$sound && this.$sound.play("se", "sell.mp3");
    this.$event.emit("message", msg);
  },

  // 撞上过不去的图块时的统一出口：文案由 Data/rules.json 按图元配置，
  // blockedMessage 为空串就不说话（原版撞装饰块没有反馈），
  // 没配的图元走通用模板「前面是{name}，无法通过」。
  blockedTip(block) {
    const d = block && block.data;
    const rule = terrainRule(d && d.name, this.mapJSON && this.mapJSON.rules);
    const message = rule.blockedMessage === undefined ? "blocked" : rule.blockedMessage;
    this.tip(ruleText(message, { name: blockName(block) }));
  },

  getKey(mapId, x, y) {
    return getBlockKey(mapId, x, y);
  },

  // 踩点提示：地图 JSON 里的 hints 数组，落在指定格时弹一条说明。
  // 存在的意义是给「看起来什么都没有、其实有门道」的格子一句解释——典型是
  // 20 层 (6,8)：交十字架之前楼梯块根本不存在，那格是纯空地，玩家只会觉得
  // 这层没有出口。提示不占格子、不影响通行，条件沿用 when/unless 同一套 DSL，
  // 交过十字架后自动失效，不会和已经出现的楼梯打架。
  checkHints(x, y) {
    const hints = (this.mapJSON && this.mapJSON.hints) || [];
    if (!hints.length) {
      return;
    }
    if (!this.hintCooldown) {
      this.hintCooldown = {};
    }
    const now = Date.now();
    hints.forEach((hint) => {
      if (!hint || hint.x !== x || hint.y !== y) {
        return;
      }
      if (!eventVisible(hint, this.$state)) {
        return;
      }
      const key = `${this.$state.mapId}:${hint.key || `${x},${y}`}`;
      if (now - (this.hintCooldown[key] || 0) < HINT_COOLDOWN_MS) {
        return;
      }
      this.hintCooldown[key] = now;
      // 说明类提示不挂失败音效（不像撞墙那样带 sell.mp3）
      this.$event.emit("message", hint.text);
    });
  },

  destoryTerrains({ props }) {
    const { position } = props;
    const { mapId } = this.$state;
    const { x, y } = position;
    const key = this.getKey(mapId, x, y);
    this.mapsDestroyTerrains[key] = true;
    this.mapTerrainsData[y][x] = null;
  },

  // removeBlock/markDestroyed 只写 save.mapsDestroyTerrains，不会回头改
  // mapTerrainsData 快照。若这里仍按快照出 EventBlock 节点，被拆掉的格子
  // 会每帧生成一个 vnode → render 返回 null → destroy，白做分配与 diff。
  // 统一在这里按移除记录跳过，destroy 路径与 destoryTerrains 都覆盖到。
  isDestroyedAt(x, y) {
    return !!this.mapsDestroyTerrains[this.getKey(this.$state.mapId, x, y)];
  },

  getMapTerrainsDataX() {
    const { mapId } = this.$state;
    return this.mapJSON.mapTerrains.map((row, y) => {
      return row.map((mapIndexValue, x) => {
        if (mapIndexValue === 0) {
          return null;
        }
        const key = this.getKey(mapId, x, y);
        if (this.mapsDestroyTerrains[key]) {
          return null;
        }
        return mapIndexValue;
      });
    });
  },

  getMapEventsDataX() {
    const { mapId } = this.$state;
    return this.mapJSON.mapEvents
      // 同格候选图块（24 层的魔龙/血影）按 when / unless 二选一，
      // 当前不该出现的那套直接不建节点，否则两块图叠在一起、注册表还会互相覆盖
      .filter((item) => eventVisible(item, this.$state))
      .filter((item) => !this.mapsDestroyTerrains[this.getKey(mapId, item.x, item.y)])
      .slice();
  },

  // 弹窗/对话打开时暂停一切移动
  modalOpen() {
    const s = this.$state;
    return !!(
      s.talking ||
      s.showBattle ||
      s.showShopList ||
      s.shopId ||
      s.showCompass ||
      s.showEnemyInfo ||
      s.showConfig ||
      s.showSaveSlots ||
      s.showLoadSlots ||
      s.showAbout ||
      s.showFloorInfo ||
      s.showInventory
    );
  },

  // 某格上的实心交互块（NPC / 需钥匙的门）。
  // 已被 removeBlock 标记移除的格不算实心（那是空地，可以走上去）。
  solidBlockAt(x, y) {
    const key = this.getKey(this.$state.mapId, x, y);
    if (this.mapsDestroyTerrains[key]) {
      return null;
    }
    const block = (this.$state.blockRegistry || {})[key];
    return block && isSolidBlock(block) ? block : null;
  },

  // 寻路到目标格。findPath 把非空 map[y][x] 当障碍，终点格单独放行；
  // 门/怪物/道具虽然占据格子，作为终点时仍可走到它上面完成交互。
  findPathTo(tx, ty) {
    const pos = this.$state.save.position;
    if (tx === pos.x && ty === pos.y) {
      return [];
    }
    // mapTerrainsData 是 onCreate 时的快照，门/怪物被移除后只写了
    // save.mapsDestroyTerrains，快照里该格仍是非零障碍——视觉上图块已消失，
    // BFS 却继续绕路甚至报 NO PATH。这里按移除记录实时把该格算作空地。
    // 可走图缓存一份：连点寻路（快速攻击时反复点怪）不必每格重建 13×13 数组。
    const { mapId } = this.$state;
    const destroyed = this.mapsDestroyTerrains;
    const cache = this.$walkCache;
    if (
      !cache ||
      cache.mapId !== mapId ||
      cache.destroyed !== destroyed ||
      cache.destroyedCount !== Object.keys(destroyed).length
    ) {
      const map = this.mapTerrainsData.map((row, y) =>
        row.map((v, x) => {
          const key = this.getKey(mapId, x, y);
          if (destroyed[key]) {
            return null;
          }
          // 楼梯格不当过道：否则最短路径会顺路踩上上下楼楼梯，一步走下来整层都换了。
          // 终点格由 findPath 单独放行，所以直接点楼梯仍然能走到它上面完成换层。
          if (this.stairKeys.has(key)) {
            return 1;
          }
          // NPC 这类实心块也当障碍：路线不该从 NPC 身上穿过去，
          // 否则走到一半撞上 NPC 会中断寻路并触发对话。
          // 终点格由 findPath 单独放行，所以点击 NPC 依然能走到它面前。
          if (this.solidBlockAt(x, y)) {
            return 1;
          }
          return v;
        })
      );
      this.$walkCache = {
        mapId,
        destroyed,
        destroyedCount: Object.keys(destroyed).length,
        map,
      };
    }
    return (
      findPath(
        { x: pos.x, y: pos.y },
        { x: tx, y: ty },
        {
          map: this.$walkCache.map,
          width: this.mapJSON.width,
          height: this.mapJSON.height,
        }
      ) || []
    );
  },

  // 点击空地：寻路后一格格走过去，不再瞬移到鼠标位置
  onClickx(e) {
    if (this.tween || this.modalOpen()) {
      return;
    }
    const tx = e.gameX - this.position.x;
    const ty = e.gameY - this.position.y;
    if (tx < 0 || ty < 0 || tx >= this.mapJSON.width || ty >= this.mapJSON.height) {
      return;
    }
    const path = this.findPathTo(tx, ty);
    const pos = this.$state.save.position;
    if (!path.length && (tx !== pos.x || ty !== pos.y)) {
      this.tip(ruleText("outOfBounds"));
      return;
    }
    if (path.length) {
      this.path = path;
      this.pollPath();
    }
  },

  // 任意飞翔：右键直接把主角放到目标格，不寻路、不计步、不受墙阻挡。
  // 目标格事件照常触发（楼梯/道具/NPC/怪物），与走到该格上的行为一致。
  onContextMenu(e) {
    e.cancelBubble = true;
    const settings = this.$state.save && this.$state.save.settings;
    if (settings && settings.cheatMode === false) {
      return;
    }
    if (this.modalOpen()) {
      return;
    }
    const tx = e.gameX - this.position.x;
    const ty = e.gameY - this.position.y;
    if (tx < 0 || ty < 0 || tx >= this.mapJSON.width || ty >= this.mapJSON.height) {
      return;
    }
    const pos = this.$state.save.position;
    if (tx === pos.x && ty === pos.y) {
      return;
    }
    const fromX = pos.x;
    const fromY = pos.y;

    // 丢弃正在进行的补间/寻路，否则 tick 会把坐标写回原目标
    this.tween = null;
    this.path = [];
    this.pendingInteract = null;

    // 朝向跟随传送方向（0=下 1=左 2=右 3=上，与 tryMove 一致）
    const dx = tx - fromX;
    const dy = ty - fromY;
    if (Math.abs(dx) >= Math.abs(dy)) {
      pos.sy = dx >= 0 ? 2 : 1;
    } else {
      pos.sy = dy >= 0 ? 0 : 3;
    }
    pos.x = tx;
    pos.y = ty;
    const view = this.$state.heroView || (this.$state.heroView = {});
    view.x = tx;
    view.y = ty;
    this.$state.heroFrame = 0;

    const block = (this.$state.blockRegistry || {})[this.getKey(this.$state.mapId, tx, ty)];
    if (block && block.onZhuangji && block.onZhuangji() === false) {
      // 目标格事件拒绝进入（如无钥匙）：退回起点，避免状态与视觉不一致
      pos.x = fromX;
      pos.y = fromY;
      view.x = fromX;
      view.y = fromY;
      this.$state.heroFrame = 0;
      return;
    }
    // 作弊传送本身不弹提示；目标格事件（拾取/战斗/换层等）的提示照常触发。
  },

  // 点击具体图块：先走到该格，落格后再触发事件（拾取/战斗/换层）
  // floorRef 由本层 onCreate 注入，换层后指向新层，不会串层。
  interactBlock(x, y) {
    if (this.tween || this.modalOpen()) {
      return;
    }
    const pos = this.$state.save.position;
    const path = this.findPathTo(x, y);
    if (!path.length) {
      // 站在目标格上：直接触发，无需移动
      if (pos.x === x && pos.y === y) {
        const block = (this.$state.blockRegistry || {})[this.getKey(this.$state.mapId, x, y)];
        if (block && block.onZhuangji) {
          block.onZhuangji();
        }
        return;
      }
      this.tip(ruleText("outOfBounds"));
      return;
    }
    // 记录落格后要触发的图块坐标；走到终点时由 updateTween 调用
    this.pendingInteract = { x, y, fromX: pos.x, fromY: pos.y, fromSy: pos.sy };
    this.path = path;
    this.pollPath();
  },

  // 行走速度取自设置面板，旧存档缺字段时回退默认值
  getStepMs() {
    const settings = this.$state.save && this.$state.save.settings;
    return settings && settings.stepMs > 0 ? settings.stepMs : DEFAULT_STEP_MS;
  },

  // 推进补间：完成时把逻辑坐标落到整格，渲染坐标同步到位
  updateTween() {
    if (!this.tween) {
      return;
    }
    const { fromX, fromY, fromSy, toX, toY, start } = this.tween;
    let p = (Date.now() - start) / this.getStepMs();
    const view = this.$state.heroView;
    if (p >= 1) {
      p = 1;
      this.tween = null;
      const pos = this.$state.save.position;
      pos.x = toX;
      pos.y = toY;
      // 渲染坐标精确落格，保证事件触发瞬间主角视觉也在目标格
      view.x = toX;
      view.y = toY;
      this.$state.heroFrame = 0;
      // 落格即提示：这一格若是「披着空地皮的门道」，先说明再跑图块事件
      this.checkHints(toX, toY);
      // 先移动到位，再触发图块事件
      const pending = this.pendingInteract;
      if (pending && pending.x === toX && pending.y === toY) {
        this.pendingInteract = null;
        const block = (this.$state.blockRegistry || {})[this.getKey(this.$state.mapId, toX, toY)];
        const allowed = block && block.onZhuangji ? block.onZhuangji() : true;
        if (allowed === false) {
          // 事件明确拒绝进入：退回发起交互时的格子（点图块寻路可能是多步），
          // 主角最终仍停在原来的位置，不会站上目标图块
          const backX = pending.fromX === undefined ? fromX : pending.fromX;
          const backY = pending.fromY === undefined ? fromY : pending.fromY;
          const backSy = pending.fromSy === undefined ? fromSy : pending.fromSy;
          pos.x = backX;
          pos.y = backY;
          if (backSy !== undefined) {
            pos.sy = backSy;
          }
          view.x = backX;
          view.y = backY;
          this.$state.heroFrame = 0;
        }
      }
      return;
    }
    const eased = easeStep(p);
    view.x = fromX + (toX - fromX) * eased;
    view.y = fromY + (toY - fromY) * eased;
    // 4 列是走路动画帧，按补间进度切列
    this.$state.heroFrame = Math.min(3, Math.floor(p * 4));
  },

  // 摇杆已移除：移动端与桌面端统一用「点按」交互（触摸抬起 = 鼠标点击），
  // 都走 onClick → onClickx / interactBlock → BFS 寻路。
  // TODO: 键盘控制待实现（本轮只留接入点，不做玩法）。
  // 引擎已把 KeyDown/KeyUp 映射成 onKeyDown/onKeyUp 并绑定到 window
  // （见 Engine/core/EventStream.js），但键盘事件没有坐标，会被直接派发到
  // 根节点。届时在根 view 上声明 onKeyDown，按 e.code 分派：
  // 方向键/WASD → tryMove(dx, dy) 逐格移动，Enter/空格 → 触发当前控件的 onClick。

  startStep(pos, tx, ty) {
    this.tween = {
      fromX: pos.x,
      fromY: pos.y,
      fromSy: pos.sy,
      toX: tx,
      toY: ty,
      start: Date.now(),
    };
    const stats = this.$state.save.stats;
    if (stats) {
      stats.steps = (stats.steps || 0) + 1;
    }
    this.playStep();
    return true;
  },

  // 走一格：先补间走到目标格，落格后再触发事件。
  // 空地直接走；墙/无钥匙门不可进入并弹 tips；道具/敌人/楼梯/NPC 走上去再触发。
  tryMove(dx, dy, keepPending = false) {
    if (this.tween || this.modalOpen()) {
      return false;
    }
    // 永远只走一格，杜绝异常大跳（点击寻路的 step 本就是单格）
    dx = Math.sign(dx);
    dy = Math.sign(dy);
    const { save } = this.$state;
    const pos = save.position;
    if (dx < 0) {
      pos.sy = 1;
    } else if (dx > 0) {
      pos.sy = 2;
    } else if (dy > 0) {
      pos.sy = 0;
    } else if (dy < 0) {
      pos.sy = 3;
    }
    if (!dx && !dy) {
      return false;
    }

    const map = this.mapJSON;
    const tx = pos.x + dx;
    const ty = pos.y + dy;
    if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) {
      this.tip(ruleText("outOfBounds"));
      return false;
    }

    const key = this.getKey(this.$state.mapId, tx, ty);
    const destroyed = save.mapsDestroyTerrains;
    const wasDestroyed = !!(destroyed && destroyed[key]);
    const block = (this.$state.blockRegistry || {})[key];

    if (!block || wasDestroyed) {
      // 空地：直接走过去。沿点击路径前进时保留 interactBlock 记下的
      // 最终目标与起点，否则中间空格会把待触发事件清掉。
      if (!keepPending) {
        this.pendingInteract = null;
      }
      return this.startStep(pos, tx, ty);
    }

    const { type, name } = block.data || {};
    // 单向箭头：进入该格必须沿箭头方向移动，离开方向不限（反向穿行被挡）。
    // 必须在墙判定之前（箭头名字不含 Wall，但要在实心/装饰分支前拦截）。
    const arrowDir = arrowDirOf(block);
    if (arrowDir && !wasDestroyed) {
      if (dx !== arrowDir[0] || dy !== arrowDir[1]) {
        this.tip(ruleText("arrowBlocked"));
        return false;
      }
      this.pendingInteract = null;
      return this.startStep(pos, tx, ty);
    }
    // 暗墙：平时隐形。首次撞上揭示为黄墙（永久记录进存档），之后
    // block.data 已换成黄墙，自然落进下面的普通墙分支。
    if (isDarkWallBlock(block) && !wasDestroyed) {
      if (!save.revealedDarkWalls) {
        save.revealedDarkWalls = {};
      }
      if (!save.revealedDarkWalls[key]) {
        save.revealedDarkWalls[key] = true;
        block.revealAsWall();
        this.tip(ruleText("darkWallFound"));
      }
      return false;
    }
    // 墙：不可进入，弹 tips（点名具体是哪种墙）
    if (type === "terrains" && /Wall$/.test(name || "")) {
      this.blockedTip(block);
      return false;
    }
    // 实心交互块（NPC / 门）：撞上去人物不移动，停在当前格（相邻格），
    // 只触发该块自己的交互：
    // - NPC：触发对话，人物不会走到 NPC 身上
    // - 黄/红/蓝门：先判钥匙，有钥匙开门（播开门动画），没钥匙弹提示
    // - 钢门：不带钥匙逻辑，就是一面墙，撞上去只弹「打不开」；
    //   带事件链的钢门（如 MT10 那扇撞开即消失）在这一步就把事件跑掉
    // 事件当场触发，不延后到落格 —— 人物根本没有落到那一格。
    if (isSolidBlock(block)) {
      this.pendingInteract = null;
      block.onZhuangji();
      return false;
    }
    // 其余门形图块（目前 mapping 里只剩已挂事件的图块会走到这里）：
    // 门前先触发事件，事件通过才走上去。钢门/花形门已在 isSolidBlock 拦住，
    // 撞上去永远停在门前；带事件的由 onZhuangji 当场处理。
    if (type === "terrains" && /Door$/.test(name || "")) {
      const opened = block.onZhuangji();
      if (opened === false) {
        return false; // 事件拒绝进入，onZhuangji 已弹 tips；主角停在门前
      }
      this.pendingInteract = null;
      return this.startStep(pos, tx, ty);
    }
    // 装饰块（星星/熔岩/商店柜台）：纯背景，不可踩上去。
    // 原实现落到最后的「走上去」分支一律放行，主角能走进熔岩区中央，
    // 被四周实心块围死后点哪都提示「无法到达那里」。
    // 走到这里还没被处理的，只有怪物/道具/带事件链的图块（楼梯等）可踩上触发。
    if (!block.event && !["enemys", "boss", "items"].includes(type)) {
      this.blockedTip(block);
      return false;
    }
    // 道具/敌人/楼梯：先走上去，落格后再触发事件。
    // 沿点击路径走到最终目标时沿用 interactBlock 记录的起点，便于事件拒绝后退回。
    const pending = this.pendingInteract;
    if (!(keepPending && pending && pending.x === tx && pending.y === ty)) {
      this.pendingInteract = { x: tx, y: ty, fromX: pos.x, fromY: pos.y, fromSy: pos.sy };
    }
    return this.startStep(pos, tx, ty);
  },

  playStep() {
    try {
      this.$sound && this.$sound.play("se", "step.mp3");
    } catch (e) {
      // 音效缺失不影响移动
    }
  },

  pollPath() {
    if (this.tween || !this.path.length || this.modalOpen()) {
      return;
    }
    // findPath 返回的是「目标 → 起点」逆序，pop 才是从主角旁边那格开始走
    const step = this.path.pop();
    const pos = this.$state.save.position;
    const ok = this.tryMove(step.x - pos.x, step.y - pos.y, true);
    if (!ok) {
      this.path = [];
    }
  },

  tick() {
    this.updateTween();
    this.pollPath();
  },

  render() {
    this.tick();
    // 候选图块（when / unless）按存档实时重算：21 层楼梯要等击败魔王且
    // 持有心之灵杖才出现，24 层魔龙/血影随 flags.sealOpen 切换。onCreate 只
    // 拍一次快照的话，同层内状态一变（打赢、交灵杖）图块就得等重新进层才更新。
    // 一张图事件块只有几十个，逐帧过滤的开销可以忽略，key 不变时 diff 会复用实例。
    this.mapEventsData = this.getMapEventsDataX();
    return (
      <view {...this.mapContainerProps} onClick={this.onClickx} onContextMenu={this.onContextMenu}>
        {this.mapTerrainsData.map((row, y) => {
          return row.map((value, x) => {
            // 已拆除的格子直接跳过：不要为它生成 EventBlock vnode，
            // 否则每帧 create → render(null) → destroy，白白分配与 diff。
            if (!value || this.isDestroyedAt(x, y)) {
              return null;
            }
            // key 必须含 mapId：diff 按 props.key 复用实例，换层时若只按 index
            // 复用，EventBlock.onCreate 不重跑，key/value 仍是上一层的，导致楼梯/图块失效
            return (
              <EventBlock key={this.getKey(this.$state.mapId, x, y)} value={value} x={x} y={y} />
            );
          });
        })}
        {this.mapEventsData.map((item) => {
          return (
            <EventBlock
              key={this.getKey(this.$state.mapId, item.x, item.y)}
              {...item}
            />
          );
        })}
        <Hero />
      </view>
    );
  },
};
