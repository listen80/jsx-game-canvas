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
const figureEvents = ["TouchStart", "TouchEnd", "TouchMove", "TouchCancel"];

const keyEvents = ["KeyDown", "KeyUp"];

const listEvents = [...mouseEvents, ...figureEvents];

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
    e.name = map[e.type];
    // 仅 touchmove 阻止页面滚动；touchstart/end 放行以保留浏览器合成的 click
    if (e.type === "touchmove") {
      e.preventDefault();
    }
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
