import { baseStyle } from "../const/style";
import Draw from "./Draw";
import Particles from "./Particles";
import { getNodeOffset } from "../utils/layout";
import {
  isArray,
  isBoolean,
  isDisalbedElement,
  isComponent,
  isElement,
  isUndefined,
} from "../utils/type";

export default class Render extends Draw {
  constructor(config, $loader) {
    super();
    this.config = config.screen;
    this.$loader = $loader;
    // 粒子层 + 静态节点离屏缓存 + 可选光照（由 Game 每帧设置 light 源）。
    this.particles = new Particles();
    this.$nodeCache = new Map();
    this.light = null;
    this.$lastFrameTime = performance.now();
    this.initCanvas();
  }

  getImage(src) {
    const image = this.$loader.getResource("image");
    // Loader 现在按 Image/ / Sprite/ 前缀分桶保存；同时兼容 SaveSlots 直接
    // 注册进桶的裸 key（存档截图），按精确键 → Image → Sprite 的顺序查。
    return image[src] || image[`Image/${src}`] || image[`Sprite/${src}`];
  }

  initCanvas() {
    const { pixelRatio, el, width = 13, height = 13 } = this.config;

    const canvas = document.createElement("canvas");
    this.canvas = canvas;
    this.context = canvas.getContext("2d");

    this.canvas.width = width * pixelRatio;
    this.canvas.height = height * pixelRatio;

    const dom = document.querySelector(el || "#game") || document.body;
    dom && dom.appendChild(this.canvas);

    this.mergeStyle(baseStyle);
  }

  mergeStyle(style) {
    Object.assign(this.context, style);
  }

  drawNode(node, offsetX, offsetY, offsetParent) {
    // 标记 cacheKey 的静态节点只绘制一次到离屏 canvas，之后直接贴图。
    // key 里带上图片就绪状态：首帧图没到就缓存空图，图到后自动换缓存。
    if (node.props && node.props.cacheKey && this.drawCachedNode(node, offsetX, offsetY)) {
      return;
    }
    const { context } = this;
    context.save();
    // 任一子节点绘制抛错都必须 restore：Engine 帧循环会吞掉异常继续下一帧，
    // 若 state 栈只压不弹，之后的 globalAlpha/font/fillStyle 会逐帧串色并无限增长。
    try {
      this.paintNode(node, offsetX, offsetY, offsetParent);
    } finally {
      context.restore();
    }
  }

  paintNode(node, offsetX, offsetY, offsetParent) {
    const { children, props } = node;
    if (props) {
      const {
        style,
        image,
        text,
        border,
        bgImage,
        bgColor,
        lineGradient,
      } = props;

      if (style) {
        this.mergeStyle(style);
      }

      if (bgColor) {
        this.drawBackgroundColor(node, offsetX, offsetY);
      }

      if (bgImage) {
        this.drawBackgroundImage(node, offsetX, offsetY);
      }

      if (image) {
        this.drawImage(node, offsetX, offsetY);
      }

      // 布尔 text 同样不画：`text={cond && "…"}` 在 cond 为假时是 false，
      // 直接写进画布就是字面量「false」。
      if (text != null && !isBoolean(text)) {
        this.drawText(node, offsetX, offsetY, offsetParent);
      }

      if (border) {
        this.drawBorder(node, offsetX, offsetY);
      }

      if (lineGradient) {
        this.drawLineGradient(node, offsetX, offsetY);
      }
    }

    children.forEach((child) =>
      this.renderAnything(child, offsetX, offsetY, node)
    );

    // 粒子层挂在指定节点（地图容器）的子树里绘制：既跟随该容器的坐标偏移，
    // 又天然被排在它之后渲染的对话/弹窗/消息盖住。原来放在整棵树之后，
    // 开面板时金色粒子会浮在弹窗上面。
    if (props && props.particleLayer) {
      this.particles.draw(this.context, this.config.pixelRatio, offsetX, offsetY);
    }
    // 光照暗角同样挂在地图容器层：覆盖已画的地图与侧栏，但排在
    // 对话/弹窗/消息之前，弹窗不再被整体压暗。
    if (props && props.lightLayer) {
      this.drawLight(offsetX, offsetY);
    }
  }

  drawCachedNode(node, offsetX, offsetY) {
    const { cacheKey, size, bgImage } = node.props;
    const { width = 0, height = 0 } = size || {};
    const pixelRatio = this.config.pixelRatio;
    const imageReady = !bgImage || !!this.getImage(bgImage);
    const key = `${cacheKey}|${width}x${height}|${imageReady ? 1 : 0}`;
    let entry = this.$nodeCache.get(key);
    if (!entry) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.ceil(width * pixelRatio));
      canvas.height = Math.max(1, Math.ceil(height * pixelRatio));
      const ctx = canvas.getContext("2d");
      Object.assign(ctx, baseStyle);
      const liveContext = this.context;
      this.context = ctx;
      try {
        ctx.save();
        this.paintNode(node, 0, 0, null);
        ctx.restore();
      } finally {
        this.context = liveContext;
      }
      entry = canvas;
      this.$nodeCache.set(key, entry);
    }
    this.context.drawImage(entry, offsetX * pixelRatio, offsetY * pixelRatio);
    return true;
  }

  renderAnything(createdNode, offsetX, offsetY, offsetParent) {
    // undefined null
    // string number
    // array
    // component
    // view node
    if (isUndefined(createdNode)) {
      return;
    }
    // React 语义：布尔值不产生任何输出。条件渲染 `{cond && <view/>}` 在
    // cond 为 false 时子节点就是 false，若继续走 drawTextPrimitiv 会把
    // 字面量「false」画进画面（对话框最后一句、战斗提示都出现过）。
    if (isBoolean(createdNode)) {
      return;
    }
    if (isElement(createdNode)) {
      // view node
      this.renderElementNode(createdNode, offsetX, offsetY, offsetParent);
      return;
    }
    if (isDisalbedElement(createdNode)) {
      this.drawTextPrimitiv(createdNode, offsetX, offsetY, offsetParent);
      return;
    }
    if (isArray(createdNode)) {
      createdNode.forEach((child) =>
        this.renderAnything(child, offsetX, offsetY, offsetParent)
      );
      return;
    }
    if (isComponent(createdNode)) {
      this.renderAnything(createdNode.$node, offsetX, offsetY, offsetParent);
      return;
    }
  }

  renderElementNode(node, offsetX, offsetY, offsetParent) {
    // 与 EventStream 共用偏移换算，杜绝渲染位置与命中区漂移
    const rect = getNodeOffset(node.props, offsetX, offsetY);
    this.drawNode(node, rect.x, rect.y, offsetParent);
  }

  // offsetX/offsetY 由承载它的地图容器传入（格），light.x/y 是地图格坐标。
  drawLight(offsetX = 0, offsetY = 0) {
    if (!this.light || this.light.enabled === false) {
      return;
    }
    const pixelRatio = this.config.pixelRatio;
    // light.x / light.y 是地图格坐标（和 Hero 的 heroView 同一坐标系），
    // 必须叠加地图容器偏移才能落到屏幕上；偏移直接取自容器节点，
    // 不再依赖跨对象的 mapOffset 通道。
    const cx = (offsetX + this.light.x + 0.5) * pixelRatio;
    const cy = (offsetY + this.light.y + 0.5) * pixelRatio;
    const radius = (this.light.radius || 4) * pixelRatio;
    const gradient = this.context.createRadialGradient(cx, cy, radius * 0.15, cx, cy, radius);
    const darkness = this.light.darkness == null ? 0.5 : this.light.darkness;
    gradient.addColorStop(0, "rgba(0,0,0,0)");
    gradient.addColorStop(1, `rgba(0,0,0,${darkness})`);
    this.context.fillStyle = gradient;
    this.context.fillRect(0, 0, this.canvas.width, this.canvas.height);
  }

  render(createdNode) {
    const now = performance.now();
    const delta = now - this.$lastFrameTime;
    this.$lastFrameTime = now;
    this.particles.update(delta);
    this.clearRect();
    this.renderAnything(createdNode, 0, 0, null);
  }
}
