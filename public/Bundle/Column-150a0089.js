// 游戏主字体：站酷快乐体（OFL 免费商用），完整 TTF 放在 public/Fonts/，
// 由 Loader 用 FontFace API 注册并在首屏等就绪。
// FONT_FAMILY_NAME 是注册到 FontFace 的单一家族名；FONT_FAMILY 是挂到
// canvas font 字符串上的兜底栈（主字体未就绪时回退系统楷体/无衬线）。
const FONT_FAMILY_NAME = 'ZCOOL KuaiLe';
const FONT_FAMILY = `"${FONT_FAMILY_NAME}", "楷体", sans-serif`;

// 渲染定位与事件命中必须用同一套对齐换算，否则「看到的按钮」和
// 「点得到的按钮」会错位。提升为模块常量，避免每个节点每帧新建对象。
const OFFSET_ALIGN = {
  left: 0,
  center: -0.5,
  right: -1
};
const OFFSET_VERTICAL_ALIGN = {
  top: 0,
  middle: -0.5,
  bottom: -1
};

// 渲染与命中判定共用同一套偏移换算。
// 两边各写一份时，任何一侧漏了 align / 小数行距都会造成「看得见、点不到」。
function getNodeOffset(props, offsetX = 0, offsetY = 0) {
  const {
    position,
    size,
    align = "left",
    verticalAlign = "top"
  } = props || {};
  const {
    x = 0,
    y = 0
  } = position || {};
  const {
    width = 0,
    height = 0
  } = size || {};
  return {
    x: offsetX + x + width * (OFFSET_ALIGN[align] ?? 0),
    y: offsetY + y + height * (OFFSET_VERTICAL_ALIGN[verticalAlign] ?? 0),
    width,
    height
  };
}

const getType = o => Object.prototype.toString.call(o).slice(8, -1);
const isPrimitive = value => {
  const type = typeof value;
  return type === "string" || type === "number";
};
const isArray = a => Array.isArray(a);
const isUndefined = o => o === undefined || o === null;
const isString = o => typeof o === "string";
const isBoolean = o => typeof o === "boolean";
const isObject = o => getType(o) === "Object";
const isComponent = createNode => createNode && isObject(createNode.createtor);
const isElement = createNode => createNode && isString(createNode.createtor);
const isDisalbedElement = createNode => isPrimitive(createNode) || isUndefined(createNode) || isBoolean(createNode);

const mouseEvents = ["Click",
// 右键用于作弊瞬移：必须启用 ContextMenu 才能生成 onContextMenu 事件
"ContextMenu"
// "Wheel",
// "MouseDown",
// "MouseUp",
// "MouseMove",
];
const touchEvents = ["TouchStart", "TouchEnd", "TouchMove", "TouchCancel"];
const keyEvents = ["KeyDown", "KeyUp"];
const listEvents = [...mouseEvents, ...touchEvents];

// 键盘事件没有坐标：e.code 存在时跳过像素命中，统一派发到树里第一个 view
// （根 view），再按 offsetParent 正常冒泡。玩法由 Game 层的 keyboard.js 处理，
// 这里只保证引擎事件通路可用且目标确定，不重复实现按键语义。

// 触摸点按判定：位移不超过该像素数、且按住不超过该毫秒数，才算一次「点击」。
// 与桌面端鼠标单击保持同一手感，避免滑动页面时被误判成点击。
const TAP_MOVE_TOLERANCE = 12;
const TAP_MAX_DURATION = 600;
// 浏览器在 touchend 之后还会补发一次合成 click，这里把它挡掉，
// 否则同一次点按会触发两遍（例如既寻路又触发图块事件）。
const SYNTHETIC_CLICK_GUARD = 800;
// 判定「合成 click 与触摸点重合」的像素半径。
// 比较的是 clientX/clientY（CSS 像素），与 TAP_MOVE_TOLERANCE 同一坐标空间，
// 不再用 canvas 后备缓冲像素（那会随设备缩放导致手感差一倍）。
const SYNTHETIC_CLICK_GUARD_PX = 16;
// 合成 click 抑制槽：保留最近若干次点按，防止快速连点时单槽被覆盖导致漏抑制。
const SYNTHETIC_CLICK_QUEUE_MAX = 8;
// 长按（移动端）＝ PC 右键：按住不动超过该毫秒数就合成一次 contextmenu。
// 之所以自己做而不是等浏览器的 contextmenu：touchstart 里 preventDefault 之后
// 安卓/iOS 都不会再派发原生 contextmenu，长按等于什么都没发生。
const LONG_PRESS_MS = 450;
// 长按已经合成过右键后，浏览器若仍补发一次原生 contextmenu，用它挡掉避免执行两遍。
const NATIVE_CONTEXT_GUARD = 900;
const map = Object.create(null);
[...listEvents, ...keyEvents].forEach(name => {
  map[name.toLocaleLowerCase()] = `on${name}`;
});

// 键盘事件的 $node 必须是根 view，而不是 DFS 恰好先遇到的某个叶子。
function findFirstViewNode(node) {
  if (!node) {
    return null;
  }
  if (isElement(node)) {
    return node;
  }
  if (isComponent(node)) {
    return findFirstViewNode(node.$node);
  }
  if (isArray(node)) {
    for (let i = 0; i < node.length; i++) {
      const found = findFirstViewNode(node[i]);
      if (found) {
        return found;
      }
    }
  }
  return null;
}
class EventStream {
  constructor(engine) {
    this.$render = engine.$render;
    this.canvas = this.$render.canvas;
    this.$engine = engine;
    this.pixelRatio = engine.$config.screen && engine.$config.screen.pixelRatio || 32;
    this.currentFramesList = [];
    // 多点触控：按 identifier 分别记录起点，避免后按下的手指覆盖先按下的起点
    this.touchStarts = new Map();
    // 长按计时器：每根手指一个，抬起/滑出/取消时清掉
    this.longPressTimers = new Map();
    this.nativeContextGuardAt = 0;
    // 合成 click 抑制用队列：浏览器补发的 click 可能晚到或多指同时到达，
    // 单槽会被下一次 touchend 覆盖，导致漏抑制、同一操作执行两遍。
    this.syntheticClicks = [];
    // 绑定记录：gameStop 要能完整解绑，gameStart 重入不重复绑。
    this.$bound = false;
    this.bindings = [];
    // 录像：按帧记录输入，回放时按相对帧号重新注入；回放期间屏蔽实时输入。
    this.recording = null;
    this.replay = null;
    this.replaying = false;
    this.bindEvents();
  }

  // 把 clientX/clientY 反算回「设计坐标」（格 × pixelRatio）与整格逻辑坐标。
  // 画布全屏后后备缓冲是物理像素、且设计画面等比居中带留边，所以要先按
  // rect 归一化到物理像素，再扣除 viewport 的缩放与居中偏移，回到设计坐标。
  // 命中判定（calcEvent 的 rect.x*ratio）与这里用的是同一坐标系。
  // getBoundingClientRect 是强制同步布局，只在真正需要坐标的事件里调用。
  toCanvasPoint(clientX, clientY) {
    const canvas = this.canvas;
    const rect = canvas.getBoundingClientRect();
    const bw = canvas.width;
    const bh = canvas.height;
    let nx, ny;
    if (rect.width && rect.height) {
      nx = (clientX - rect.left) / rect.width;
      ny = (clientY - rect.top) / rect.height;
    } else {
      // rect 不可用时退回 DOM 实时尺寸，每次现取避免 resize 后缓存过期。
      nx = (clientX - (canvas.offsetLeft || 0)) / (canvas.offsetWidth || bw);
      ny = (clientY - (canvas.offsetTop || 0)) / (canvas.offsetHeight || bh);
    }
    // 竖屏时 #game 被 rotateZ(90deg)，屏幕坐标轴与 canvas 轴互换并翻转。
    const rotated = rect.height > rect.width;
    const physX = rotated ? ny * bw : nx * bw;
    const physY = rotated ? (1 - nx) * bh : ny * bh;
    // 物理像素 → 设计坐标：扣除居中偏移、除以缩放。
    const vp = this.$render.viewport || {
      scale: 1,
      offsetX: 0,
      offsetY: 0
    };
    const canvasX = (physX - vp.offsetX) / vp.scale;
    const canvasY = (physY - vp.offsetY) / vp.scale;
    const ratio = this.pixelRatio;
    return {
      canvasX,
      canvasY,
      gameX: Math.floor(canvasX / ratio),
      gameY: Math.floor(canvasY / ratio)
    };
  }
  callback = e => {
    // 回放期间屏蔽真人输入，避免两套操作叠加导致录像不可复现。
    if (this.replaying) {
      return;
    }
    const type = e.type;

    // touchstart/touchmove 只用 client 像素记录起点/判滑动，不换算坐标，
    // 因此不调用 getBoundingClientRect——避免移动端每个 move 都触发强制同步布局。
    if (type === "touchstart") {
      // 每根手指独立记录起点：原先只存 touches[0]，第二根手指按下会覆盖
      // 第一根的起点，随后任意一根抬起就清空，导致双指点按产生 0 次 click。
      const touches = e.changedTouches || [];
      for (let i = 0; i < touches.length; i++) {
        const t = touches[i];
        this.touchStarts.set(t.identifier, {
          x: t.clientX,
          y: t.clientY,
          at: Date.now(),
          longPressed: false
        });
        // 长按＝右键：按住不动到点后合成 contextmenu（移动端没有右键键）
        this.startLongPress(t.identifier, t.clientX, t.clientY);
      }
      e.preventDefault();
      return;
    }
    if (type === "touchmove") {
      // 手指滑出容差就取消长按：滚动/拖动地图不该在地图上触发右键
      const moving = e.touches || [];
      for (let i = 0; i < moving.length; i++) {
        const t = moving[i];
        const start = this.touchStarts.get(t.identifier);
        if (start && (Math.abs(t.clientX - start.x) > TAP_MOVE_TOLERANCE || Math.abs(t.clientY - start.y) > TAP_MOVE_TOLERANCE)) {
          this.clearLongPress(t.identifier);
        }
      }
      e.preventDefault();
      return;
    }
    if (type === "touchcancel") {
      const touches = e.changedTouches || [];
      for (let i = 0; i < touches.length; i++) {
        this.clearLongPress(touches[i].identifier);
        this.touchStarts.delete(touches[i].identifier);
      }
      e.preventDefault();
      return;
    }
    if (type === "touchend") {
      e.preventDefault();
      const touches = e.changedTouches || [];
      // 一次 touchend 可能同时抬起多根手指：逐个独立判定并合成点击。
      // 原实现只取 touches[0]，双指同时点按会丢掉第二根手指的点击。
      // 注意：真机的 changedTouches 是原生 TouchList，只有 length 和索引、
      // 没有 forEach（此前用 touches.forEach 在真机上抛 TypeError、点按全失效）。
      // 改用 for 循环，与 touchstart/touchcancel 一致。
      for (let i = 0; i < touches.length; i++) {
        const touch = touches[i];
        const start = this.touchStarts.get(touch.identifier);
        this.clearLongPress(touch.identifier);
        this.touchStarts.delete(touch.identifier);
        // 一次 touchend 里任意一根手指无效（无起点/滑动/长按）都只跳过它自己，
        // 不能 return 掉整个循环——否则同批抬起的其他手指全丢点。
        if (!start) {
          continue;
        }
        // 长按已经合成过右键：抬手不再补一次点击（否则长按＝右键 + 一次寻路）
        if (start.longPressed) {
          continue;
        }
        const moved = Math.abs(touch.clientX - start.x) > TAP_MOVE_TOLERANCE || Math.abs(touch.clientY - start.y) > TAP_MOVE_TOLERANCE;
        const held = Date.now() - start.at > TAP_MAX_DURATION;
        if (moved || held) {
          continue; // 滑动/长按不触发点击，但仍要处理同批其他手指
        }
        const {
          canvasX,
          canvasY,
          gameX,
          gameY
        } = this.toCanvasPoint(touch.clientX, touch.clientY);
        // 抑制信息用 client 像素记录，和浏览器补发的 click 处于同一坐标空间。
        this.syntheticClicks.push({
          x: touch.clientX,
          y: touch.clientY,
          at: Date.now()
        });
        if (this.syntheticClicks.length > SYNTHETIC_CLICK_QUEUE_MAX) {
          this.syntheticClicks.shift();
        }
        // 合成一次 click：复用同一套坐标与命中判定。
        // 原生 TouchEvent 的属性挂在原型上，展开运算符拿不到，
        // 因此显式构造一个只含引擎所需字段的普通对象。
        const synthetic = {
          type: "click",
          name: map.click,
          canvasX,
          canvasY,
          gameX,
          gameY,
          code: undefined,
          cancelBubble: false
        };
        this.recordInput(synthetic);
        this.collectEvent(synthetic);
      }
      return;
    }

    // 浏览器在 touchend 之后常补发一次合成 click（preventDefault 拦不住所有浏览器），
    // 同一次点按触发两遍会让「开门扣两把钥匙」这类操作出错。
    // 用队列而非单槽：快速连点/多指时每次 touchend 不再覆盖上一条记录；
    // 匹配成功后才从队列移除，未匹配的老记录随时间过期自然淘汰。
    if (type === "click" && this.syntheticClicks.length) {
      const now = Date.now();
      const index = this.syntheticClicks.findIndex(item => now - item.at < SYNTHETIC_CLICK_GUARD && Math.abs(e.clientX - item.x) <= SYNTHETIC_CLICK_GUARD_PX && Math.abs(e.clientY - item.y) <= SYNTHETIC_CLICK_GUARD_PX);
      if (index !== -1) {
        this.syntheticClicks.splice(index, 1);
        return;
      }
    }

    // 键盘事件（绑在 window）没有 clientX/clientY，换算会得到 NaN；
    // 直接派发，命中判定按 e.code 走根节点分支。
    if (type === "keydown" || type === "keyup") {
      e.name = map[type];
      this.recordInput(e);
      this.collectEvent(e);
      return;
    }

    // 长按已经合成过 contextmenu：浏览器随后补发的原生右键事件直接丢弃，
    // 否则同一次长按会执行两遍（作弊瞬移两次、对话跳两次）。
    if (type === "contextmenu") {
      e.preventDefault();
      if (Date.now() < this.nativeContextGuardAt) {
        return;
      }
    }
    const {
      canvasX,
      canvasY,
      gameX,
      gameY
    } = this.toCanvasPoint(e.clientX, e.clientY);
    e.canvasX = canvasX;
    e.canvasY = canvasY;
    e.gameX = gameX;
    e.gameY = gameY;
    e.name = map[type];
    this.recordInput(e);
    this.collectEvent(e);
  };
  collectEvent(e) {
    this.currentFramesList.push(e);
  }

  // ---- 录像 / 回放 -------------------------------------------------------
  // 输入按帧号记录（不是墙钟时间），回放时按相对帧注入，配合确定性战斗
  // 就能复现整段操作。只存引擎事件所需的字段，不存原生事件对象。
  recordInput(e) {
    if (!this.recording || this.replaying) {
      return;
    }
    this.recording.events.push({
      f: this.$engine.$frame || 0,
      t: e.type,
      x: e.canvasX,
      y: e.canvasY,
      gx: e.gameX,
      gy: e.gameY,
      c: e.code
    });
  }
  startRecording() {
    this.replay = null;
    this.replaying = false;
    this.recording = {
      events: []
    };
    return true;
  }
  stopRecording() {
    const events = this.recording ? this.recording.events : [];
    this.recording = null;
    return events;
  }
  isRecording() {
    return !!this.recording;
  }
  isReplaying() {
    return !!this.replay;
  }
  startReplay(events, onDone) {
    if (!events || !events.length) {
      return false;
    }
    this.recording = null;
    this.replay = {
      events: events.slice(),
      index: 0,
      base: this.$engine.$frame || 0,
      first: events[0].f || 0,
      onDone
    };
    this.replaying = true;
    return true;
  }

  // 每帧由 Engine 调用：到点的录像事件重新进入正常的事件收集/命中流程。
  tick() {
    const rep = this.replay;
    if (!rep) {
      return;
    }
    const relative = (this.$engine.$frame || 0) - rep.base;
    while (rep.index < rep.events.length && rep.events[rep.index].f - rep.first <= relative) {
      const r = rep.events[rep.index++];
      const isKey = r.t === "keydown" || r.t === "keyup";
      const e = {
        type: r.t,
        name: map[r.t] || "onClick",
        code: isKey ? r.c : undefined,
        cancelBubble: false,
        // 回放对象是普通对象，处理器里会调 preventDefault（方向键/空格），
        // 缺这个方法会抛错被 runEvent 吞掉，表现为「事件到了但没动作」。
        preventDefault() {}
      };
      if (!isKey) {
        e.canvasX = r.x;
        e.canvasY = r.y;
        e.gameX = r.gx;
        e.gameY = r.gy;
      }
      this.collectEvent(e);
    }
    if (rep.index >= rep.events.length) {
      this.replay = null;
      this.replaying = false;
      rep.onDone && rep.onDone();
    }
  }
  runEvent(element, name, e) {
    if (!element) {
      return;
    }
    const {
      props,
      offsetParent
    } = element;
    e.props = props;
    // 单个处理器抛错不能阻断冒泡链，也不能中断事件派发：
    // 事件处理器里大多是业务代码（购买/移动等），一处异常不该让整个
    // 交互系统停摆。异常会被 Engine 的帧循环捕获，这里就地隔离即可。
    try {
      props?.[name]?.(e, props);
    } catch (error) {
      console.error("[EventStream] 事件处理器异常", error);
    }
    !e.cancelBubble && this.runEvent(offsetParent, name, e);
  }
  runEvents() {
    // 先取出再清空：即使派发过程中抛错，本帧事件也不会残留到下一帧
    // 被重复触发（否则一次点击可能连续购买两次）。
    const frames = this.currentFramesList;
    this.currentFramesList = [];
    frames.forEach(e => {
      const {
        name,
        $node
      } = e;
      this.runEvent($node, name, e);
    });
  }
  clearLongPress(identifier) {
    const timer = this.longPressTimers.get(identifier);
    if (timer) {
      clearTimeout(timer);
      this.longPressTimers.delete(identifier);
    }
  }
  // 移动端没有右键：按住不动到 LONG_PRESS_MS 就合成一次 contextmenu，
  // 走和 PC 右键完全相同的命中/冒泡链路（地图作弊传送、对话跳过都吃这一套）。
  startLongPress(identifier, clientX, clientY) {
    this.clearLongPress(identifier);
    const timer = setTimeout(() => {
      this.longPressTimers.delete(identifier);
      const start = this.touchStarts.get(identifier);
      if (!start || start.longPressed) {
        return;
      }
      start.longPressed = true;
      // 抬手时浏览器若补发 click，用同一套抑制队列挡掉
      this.syntheticClicks.push({
        x: clientX,
        y: clientY,
        at: Date.now()
      });
      if (this.syntheticClicks.length > SYNTHETIC_CLICK_QUEUE_MAX) {
        this.syntheticClicks.shift();
      }
      this.nativeContextGuardAt = Date.now() + NATIVE_CONTEXT_GUARD;
      // 轻震一下作为反馈（不支持的设备静默跳过）
      try {
        navigator.vibrate && navigator.vibrate(12);
      } catch (error) {
        // 忽略：部分浏览器在无用户手势时会拒绝 vibrate
      }
      const {
        canvasX,
        canvasY,
        gameX,
        gameY
      } = this.toCanvasPoint(clientX, clientY);
      const synthetic = {
        type: "contextmenu",
        name: map.contextmenu,
        canvasX,
        canvasY,
        gameX,
        gameY,
        code: undefined,
        cancelBubble: false,
        // 处理器里可能调 preventDefault（右键已在上游拦掉默认菜单）
        preventDefault() {}
      };
      this.recordInput(synthetic);
      this.collectEvent(synthetic);
    }, LONG_PRESS_MS);
    this.longPressTimers.set(identifier, timer);
  }
  bind(events, dom) {
    events.forEach(name => {
      const type = name.toLowerCase();
      dom.addEventListener(type, this.callback, {
        passive: false
      });
      this.bindings.push({
        dom,
        type
      });
    });
  }
  bindEvents() {
    if (this.$bound) {
      return;
    }
    this.bind(listEvents, this.canvas);
    this.bind(keyEvents, window);
    this.$bound = true;
  }
  destroy() {
    if (!this.$bound) {
      return;
    }
    this.bindings.forEach(({
      dom,
      type
    }) => {
      dom.removeEventListener(type, this.callback, {
        passive: false
      });
    });
    this.bindings = [];
    this.$bound = false;
    this.currentFramesList = [];
    this.longPressTimers.forEach(timer => clearTimeout(timer));
    this.longPressTimers.clear();
    this.nativeContextGuardAt = 0;
    this.touchStarts.clear();
    this.syntheticClicks = [];
    this.recording = null;
    this.replay = null;
    this.replaying = false;
  }
  calcChildren(node, offsetX, offsetY, offsetParent) {
    const {
      children
    } = node;
    children.forEach(child => this.calcAnything(child, offsetX, offsetY, node));
  }
  calcNode(node, offsetX, offsetY, offsetParent) {
    // 与 Render 共用同一套偏移换算，避免可见位置和命中区各算各的
    const rect = getNodeOffset(node.props, offsetX, offsetY);
    node.offsetParent = offsetParent;
    this.calcEvent(node, rect);
    this.calcChildren(node, rect.x, rect.y, offsetParent);
  }
  calcEvent(node, rect) {
    const {
      props
    } = node;
    if (!props) {
      return;
    }
    // 只显示不拦事件的节点（如顶层的消息提示）：画在最上层但让点击穿透到下面，
    // 否则提示条会挡住弹窗里的按钮，玩家点了没反应。
    if (props.pointerEvents === "none") {
      return;
    }
    const ratio = this.pixelRatio;
    const left = rect.x * ratio;
    const top = rect.y * ratio;
    const right = left + rect.width * ratio;
    const bottom = top + rect.height * ratio;
    this.currentFramesList.forEach(e => {
      if (e.code) {
        // 键盘事件没有坐标，注释约定派发到根节点。DFS 会访问到每个 view，
        // 若每次都覆盖 $node，最终落到树里最后一个叶子（Msg/FPS/弹窗按钮），
        // 从错误位置冒泡。首次命中即锁定，才是真正的根节点。
        if (!e.$node) {
          e.$node = node;
        }
        return;
      }
      // 像素级命中：小数行距 / 居中控件也能精确点到。
      // gameX/gameY 仍保留给按整格索引的逻辑（如右键作弊瞬移）。
      if (e.canvasX >= left && e.canvasX < right && e.canvasY >= top && e.canvasY < bottom) {
        e.$node = node;
      }
    });
  }
  calcAnything(createdNode, offsetX, offsetY, offsetParent) {
    // undefined null
    // string number
    // array
    // component
    // view node
    if (isElement(createdNode)) {
      // view node
      this.calcNode(createdNode, offsetX, offsetY, offsetParent);
      return;
    }
    if (isDisalbedElement(createdNode)) {
      return;
    }
    if (isArray(createdNode)) {
      createdNode.forEach(child => this.calcAnything(child, offsetX, offsetY, offsetParent));
      return;
    }
    if (isComponent(createdNode)) {
      this.calcAnything(createdNode.$node, offsetX, offsetY, offsetParent);
      return;
    }
  }
  calc(node) {
    // 键盘事件在遍历前锁定根 view：否则 calcEvent 会把首个被访问的节点
    // 当成根，冒泡起点随树结构漂移。
    const hasKeyEvent = this.currentFramesList.some(e => !!e.code);
    if (hasKeyEvent) {
      const rootView = findFirstViewNode(node);
      this.currentFramesList.forEach(e => {
        if (e.code && !e.$node && rootView) {
          e.$node = rootView;
        }
      });
    }
    this.calcAnything(node, 0, 0, null);
    this.runEvents();
  }
}

function clone(obj) {
  // structuredClone 走二进制深拷贝，比 JSON.parse(JSON.stringify) 快一截，
  // 自动存档（战斗/开门/换层前 saveSlot）在动作帧里同步执行，这里是热路径。
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(obj);
    } catch (e) {
      // 含函数等不可克隆字段时退回 JSON 深拷贝
    }
  }
  return JSON.parse(JSON.stringify(obj));
}

function calcLength(str) {
  let len = 0;
  for (let i = 0; i < str.length; i++) {
    if (str.charCodeAt(i) > 127) {
      len += 2;
    } else {
      len += 1;
    }
  }
  return len;
}

function setStorage(key, value) {
  return localStorage.setItem(key, JSON.stringify(value));
}
function getStorage(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch (e) {
    return null;
  }
}

// 通用网格 BFS 寻路：grid[y][x] 为真值表示障碍；返回从起点邻格到终点的路径
// （逆序：靠近终点的节点在前），节点附带四邻域方向信息。无路径返回空数组。
// 网格结构由调用方提供，寻路算法本身不耦合具体游戏地图。
const findPath = (start, dist, grid, width, height) => {
  const arrivedMap = new Map();
  const path = [];
  if (start.x === dist.x && start.y === dist.y) {
    return [];
  }
  function checkStep(step) {
    const {
      x,
      y
    } = step;
    if (x === dist.x && y === dist.y) {
      while (step.start) {
        path.push(step);
        step = step.start;
      }
      return false;
    }
    if (x < 0 || y < 0 || x >= width || y >= height || grid[y][x] || arrivedMap.has([x, y] + '') || x === start.x && y === start.y) {
      return false;
    }
    arrivedMap.set([x, y] + '', 1);
    return true;
  }
  function getNextSteps(start) {
    const {
      x,
      y
    } = start;
    const arr = [{
      x: x - 1,
      y,
      sy: 1,
      rad: Math.PI,
      dir: 'left'
    }, {
      x: x + 1,
      y,
      sy: 2,
      rad: 0,
      dir: 'right'
    }, {
      x,
      y: y + 1,
      sy: 0,
      rad: Math.PI * 0.5,
      dir: 'bottom'
    }, {
      x,
      y: y - 1,
      sy: 3,
      rad: Math.PI * 1.5,
      dir: 'top'
    }].map(v => {
      v.start = start;
      return v;
    }).filter(checkStep);
    return arr;
  }
  const find = (starts, depth) => {
    if (depth === 0) {
      return;
    }
    if (starts.length === 0) {
      return;
    }
    const next = [];
    for (const start of starts) {
      const t = getNextSteps(start);
      if (path.length) {
        return;
      }
      next.push(...t);
    }
    find(next, depth - 1);
    return next;
  };
  find([start], Infinity);
  return path.map(v => {
    delete v.start;
    return v;
  });
};

var Grid = {
  render() {
    const {
      render,
      data,
      columns = 1,
      ...others
    } = this.props;
    return this.$createElement("view", others, data.map((el, index) => {
      const rowIndex = index % columns;
      const columnIndex = index / columns | 0;
      return render(el, {
        rowIndex,
        columnIndex,
        x: rowIndex,
        y: columnIndex
      });
    }));
  }
};

var Column = {
  render() {
    let y = 0;
    const {
      render = [],
      ...others
    } = this.props;
    return this.$createElement("view", others, render.map(child => {
      if (!child) {
        return null;
      }
      const {
        height = 1
      } = {};
      const rowEle = this.$createElement("view", {
        position: {
          y
        }
      }, child);
      y += height;
      return rowEle;
    }));
  }
};

export { Column as C, EventStream as E, FONT_FAMILY as F, Grid as G, isUndefined as a, isElement as b, isDisalbedElement as c, isArray as d, isComponent as e, FONT_FAMILY_NAME as f, getNodeOffset as g, clone as h, isBoolean as i, calcLength as j, getStorage as k, findPath as l, setStorage as s };
//# sourceMappingURL=Column-150a0089.js.map
