import { getNodeOffset } from "../utils/layout";
import {
  isArray,
  isDisalbedElement,
  isComponent,
  isElement,
} from "../utils/type";
const mouseEvents = [
  "Click",
  // 右键用于作弊瞬移：必须启用 ContextMenu 才能生成 onContextMenu 事件
  "ContextMenu",
  // "Wheel",
  // "MouseDown",
  // "MouseUp",
  // "MouseMove",
];
const touchEvents = ["TouchStart", "TouchEnd", "TouchMove", "TouchCancel"];

const keyEvents = ["KeyDown", "KeyUp"];

const listEvents = [...mouseEvents, ...touchEvents];

// TODO: 键盘控制待实现（本轮只保留事件通路，不做玩法）。
// 引擎已把 KeyDown/KeyUp 映射成 onKeyDown/onKeyUp 并绑定到 window，
// 但键盘事件没有坐标，calcEvent 会把它直接派发到根节点（e.code 存在即跳过
// 像素命中）。接入方式：在 Game/index.jsx 或 Window 场景的根 view 上声明
// onKeyDown，按 e.code 分派方向键/WASD → Floor.tryMove(dx, dy)，
// Enter/空格 → 触发当前聚焦控件的 onClick。

// 触摸点按判定：位移不超过该像素数、且按住不超过该毫秒数，才算一次「点击」。
// 与桌面端鼠标单击保持同一手感，避免滑动页面时被误判成点击。
const TAP_MOVE_TOLERANCE = 12;
const TAP_MAX_DURATION = 600;
// 浏览器在 touchend 之后还会补发一次合成 click，这里把它挡掉，
// 否则同一次点按会触发两遍（例如既寻路又触发图块事件）。
const SYNTHETIC_CLICK_GUARD = 800;
// 判定「合成 click 与触摸点重合」的像素半径
const SYNTHETIC_CLICK_GUARD_PX = 16;

const map = Object.create(null);

[...listEvents, ...keyEvents].forEach((name) => {
  map[name.toLocaleLowerCase()] = `on${name}`;
});
export default class EventStream {
  constructor(engine) {
    this.$render = engine.$render;
    this.canvas = this.$render.canvas;
    this.$engine = engine;
    this.pixelRatio = (engine.$config.screen && engine.$config.screen.pixelRatio) || 32;
    this.currentFramesList = [];
    this.touchStart = null;
    this.lastSyntheticClickAt = 0;
    this.lastSyntheticClickPoint = null;
    this.bindEvents();

    const canvas = this.canvas;
    this.canvas.$offsetWidth = canvas.offsetWidth;
    this.canvas.$offsetHeight = canvas.offsetHeight;
  }
  callback = (e) => {
    const canvas = this.canvas;
    const { pixelRatio = 32 } = this.$engine.$config.screen || {};
    const width = canvas.width;
    const height = canvas.height;

    // 触摸事件没有 offsetX/offsetY，统一从 touches / clientX 取指针坐标
    const touch =
      (e.changedTouches && e.changedTouches[0]) ||
      (e.touches && e.touches[0]);
    const clientX = touch ? touch.clientX : e.clientX;
    const clientY = touch ? touch.clientY : e.clientY;

    const rect = canvas.getBoundingClientRect();
    let nx, ny;
    if (rect.width && rect.height) {
      nx = (clientX - rect.left) / rect.width;
      ny = (clientY - rect.top) / rect.height;
    } else {
      nx = (clientX - (canvas.$offsetLeft || 0)) / (canvas.$offsetWidth || width);
      ny = (clientY - (canvas.$offsetTop || 0)) / (canvas.$offsetHeight || height);
    }

    // 竖屏时 #game 被 rotateZ(90deg)，屏幕坐标轴与 canvas 轴互换并翻转
    const rotated = rect.height > rect.width;
    let canvasX, canvasY;
    if (rotated) {
      canvasX = ny * width;
      canvasY = (1 - nx) * height;
    } else {
      canvasX = nx * width;
      canvasY = ny * height;
    }

    e.canvasX = canvasX;
    e.canvasY = canvasY;
    e.gameX = Math.floor(canvasX / pixelRatio);
    e.gameY = Math.floor(canvasY / pixelRatio);

    // 移动端与桌面端统一走 onClick：触摸抬手时合成一次 click 派发，
    // 所有交互组件（地图寻路、图块、弹窗按钮、对话翻页）都只认 onClick，
    // 桌面鼠标与移动端手指因此是同一套代码路径、同一手感。
    if (e.type === "touchstart") {
      // 记录起点：抬手时若位移过大或超时，说明是滑动而非点按
      this.touchStart = { x: clientX, y: clientY, at: Date.now() };
      // 阻止浏览器把触摸转成 click（我们自己合成），也阻止长按菜单/滚动
      e.preventDefault();
      return;
    }
    if (e.type === "touchmove") {
      e.preventDefault();
      return;
    }
    if (e.type === "touchcancel") {
      this.touchStart = null;
      e.preventDefault();
      return;
    }
    if (e.type === "touchend") {
      e.preventDefault();
      const start = this.touchStart;
      this.touchStart = null;
      if (!start) {
        return;
      }
      const moved =
        Math.abs(clientX - start.x) > TAP_MOVE_TOLERANCE ||
        Math.abs(clientY - start.y) > TAP_MOVE_TOLERANCE;
      const held = Date.now() - start.at > TAP_MAX_DURATION;
      if (moved || held) {
        return; // 滑动/长按不触发点击
      }
      // 合成一次 click：复用同一套坐标与命中判定。
      // 原生 TouchEvent 的属性挂在原型上，展开运算符拿不到，
      // 因此显式构造一个只含引擎所需字段的普通对象。
      this.lastSyntheticClickAt = Date.now();
      this.lastSyntheticClickPoint = { x: canvasX, y: canvasY };
      this.collectEvent({
        type: "click",
        name: map.click,
        canvasX,
        canvasY,
        gameX: e.gameX,
        gameY: e.gameY,
        // 触摸事件没有 code 字段，命中判定按像素矩形走，与鼠标一致
        code: undefined,
        cancelBubble: false,
      });
      return;
    }

    // 浏览器在 touchend 之后通常还会补发一次合成 click（preventDefault
    // 拦不住所有浏览器），同一次点按触发两遍会让「开门扣两把钥匙」这类
    // 操作出错。这里只在「时间接近且位置重合」时才判定为同一击，
    // 避免误伤触屏笔记本上紧接的真实鼠标点击。
    if (e.type === "click" && this.lastSyntheticClickPoint) {
      const point = this.lastSyntheticClickPoint;
      const near =
        Math.abs(canvasX - point.x) <= SYNTHETIC_CLICK_GUARD_PX &&
        Math.abs(canvasY - point.y) <= SYNTHETIC_CLICK_GUARD_PX;
      if (near && Date.now() - this.lastSyntheticClickAt < SYNTHETIC_CLICK_GUARD) {
        return;
      }
      this.lastSyntheticClickPoint = null;
    }

    e.name = map[e.type];
    // 右键要把事件交给画布处理，不能弹出浏览器默认菜单
    if (e.type === "contextmenu") {
      e.preventDefault();
    }
    this.collectEvent(e);
  };
  collectEvent(e) {
    this.currentFramesList.push(e);
  }
  runEvent(element, name, e) {
    if (!element) {
      return;
    }
    const { props, offsetParent } = element;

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
    frames.forEach((e) => {
      const { name, $node } = e;
      this.runEvent($node, name, e);
    });
  }
  bind(events, dom) {
    events.forEach((name) => {
      dom.addEventListener(name.toLowerCase(), this.callback, {
        passive: false,
      });
    });
  }
  bindEvents() {
    const canvas = this.canvas;
    this.bind(listEvents, canvas);
    this.bind(keyEvents, window);
  }
  calcChildren(node, offsetX, offsetY, offsetParent) {
    const { children } = node;
    children.forEach((child) =>
      this.calcAnything(child, offsetX, offsetY, node)
    );
  }
  calcNode(node, offsetX, offsetY, offsetParent) {
    // 与 Render 共用同一套偏移换算，避免可见位置和命中区各算各的
    const rect = getNodeOffset(node.props, offsetX, offsetY);
    node.offsetParent = offsetParent;
    this.calcEvent(node, rect);
    this.calcChildren(node, rect.x, rect.y, offsetParent);
  }

  calcEvent(node, rect) {
    const { props } = node;
    if (!props) {
      return;
    }
    const ratio = this.pixelRatio;
    const left = rect.x * ratio;
    const top = rect.y * ratio;
    const right = left + rect.width * ratio;
    const bottom = top + rect.height * ratio;
    this.currentFramesList.forEach((e) => {
      if (e.code) {
        e.$node = node;
        return;
      }
      // 像素级命中：小数行距 / 居中控件也能精确点到。
      // gameX/gameY 仍保留给按整格索引的逻辑（如右键作弊瞬移）。
      if (
        e.canvasX >= left &&
        e.canvasX < right &&
        e.canvasY >= top &&
        e.canvasY < bottom
      ) {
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
      createdNode.forEach((child) =>
        this.calcAnything(child, offsetX, offsetY, offsetParent)
      );
      return;
    }
    if (isComponent(createdNode)) {
      this.calcAnything(createdNode.$node, offsetX, offsetY, offsetParent);
      return;
    }
  }
  calc(node) {
    this.calcAnything(node, 0, 0, null);
    this.runEvents();
  }
}
