import { F as FONT_FAMILY, i as isBoolean, a as isUndefined, b as isElement, c as isDisalbedElement, d as isArray, e as isComponent, g as getNodeOffset, f as FONT_FAMILY_NAME, E as EventStream } from './Column-150a0089.js';
export { C as Column, F as FONT_FAMILY, G as Grid, j as calcLength, h as clone, l as findPath, k as getStorage, s as setStorage } from './Column-150a0089.js';

const baseStyle = {
  direction: 'ltr',
  fillStyle: '#fff',
  // filter: 'grayscale(.9)',
  filter: 'none',
  font: '16px ' + FONT_FAMILY,
  globalAlpha: 1,
  globalCompositeOperation: 'source-over',
  // imageSmoothingEnabled: true,
  // imageSmoothingQuality: 'low',
  imageSmoothingEnabled: false,
  lineCap: 'butt',
  lineDashOffset: 0,
  lineJoin: 'miter',
  lineWidth: 1,
  miterLimit: 10,
  shadowBlur: 0,
  shadowColor: 'rgba(0, 0, 0, 0)',
  shadowOffsetX: 0,
  shadowOffsetY: 0,
  strokeStyle: 'white',
  textAlign: 'center',
  // textBaseline: "alphabetic",
  textBaseline: 'middle'
  // textBaseline: "top",
};

class Draw {
  clearRect() {
    const {
      context
    } = this;
    const {
      canvas
    } = context;
    context.clearRect(0, 0, canvas.width, canvas.height);
  }
  drawImage(node, offsetX, offsetY) {
    const {
      pixelRatio
    } = this.config;
    const {
      props
    } = node;
    const {
      sposition = {},
      spixelRatio = {},
      image
    } = props;
    const {
      width = 0,
      height = 0
    } = props.size || {};
    const {
      context
    } = this;
    const {
      sx = 0,
      sy = 0
    } = sposition;
    const {
      swidth = width,
      sheight = height
    } = spixelRatio;
    const imgElement = this.getImage(image);
    if (imgElement) {
      // 预栅格化的矢量图集被放大到 2x 存于离屏 canvas，源坐标/源尺寸需按同倍率
      // 换算，目标矩形仍用设计坐标（由外层 setTransform 统一缩放到物理像素）。
      // 普通 PNG 图集没有该标记，倍率恒为 1，行为完全不变。
      const rasterScale = imgElement.$rasterScale || 1;
      context.drawImage(imgElement, sx * pixelRatio * rasterScale, sy * pixelRatio * rasterScale, swidth * pixelRatio * rasterScale, sheight * pixelRatio * rasterScale, offsetX * pixelRatio, offsetY * pixelRatio, width * pixelRatio, height * pixelRatio);
    }
  }
  drawBorder(node, offsetX, offsetY) {
    const {
      pixelRatio
    } = this.config;
    const {
      context
    } = this;
    const {
      width: borderWidth,
      color: borderColor
    } = node.props.border;
    const {
      width = 0,
      height = 0
    } = node.props.size || {};
    if (borderWidth) {
      context.save();
      context.lineWidth = borderWidth;
      context.beginPath();
      context.rect(offsetX * pixelRatio + borderWidth / 2, offsetY * pixelRatio + borderWidth / 2, width * pixelRatio - borderWidth, height * pixelRatio - borderWidth);
      context.strokeStyle = borderColor;
      context.stroke();
      context.closePath();
      context.restore();
    }
  }
  drawBackgroundImage(node, offsetX, offsetY) {
    const {
      pixelRatio
    } = this.config;
    const {
      context
    } = this;
    const bgImage = node.props.bgImage;
    const {
      width = 0,
      height = 0
    } = node.props.size || {};
    if (bgImage) {
      context.save();
      try {
        context.beginPath();
        context.rect(offsetX * pixelRatio, offsetY * pixelRatio, width * pixelRatio, height * pixelRatio);
        const image = this.getImage(bgImage);
        if (image) {
          // 同一张图复用 pattern：原本每帧、每个背景节点都要 createPattern，
          // 实测 MT1 每帧约 5 次，纯属浪费。
          if (!this.$patternCache) {
            this.$patternCache = new WeakMap();
          }
          let pattern = this.$patternCache.get(image);
          if (!pattern) {
            pattern = context.createPattern(image, "repeat");
            // 矢量背景按 rasterScale 倍栅格化（如 3x 后单格 96px），而这里的
            // 绘制坐标系是「设计坐标」（1 格 = pixelRatio 单位）。不缩回去的话
            // 瓦片在设计坐标系里占 rasterScale×rasterScale 格，背景砖纹既不按
            // 格子对齐，1 格高的 BlueWall 边条也只能露出瓦片顶部的一截。
            // 缩回 1/rasterScale 后瓦片正好 1 格；节点原点全是整数格，天然对齐。
            const rasterScale = image.$rasterScale || 1;
            if (rasterScale !== 1) {
              pattern.setTransform(new DOMMatrix().scale(1 / rasterScale));
            }
            this.$patternCache.set(image, pattern);
          }
          context.fillStyle = pattern;
          context.fill();
          context.closePath();
        } else {
          // 缺图时只补这一张；旧代码调用无参 loadImage() 会重加载全部图片。
          this.$loader.loadImageByName?.(bgImage)?.catch(() => {});
        }
      } finally {
        // 无论图片是否就绪都要 restore：否则缺图帧会漏掉一次配对，
        // 外层 drawNode 的 restore 反而弹出这里的 save，绘制状态栈逐帧失衡。
        context.restore();
      }
    }
  }
  drawBackgroundColor(node, offsetX, offsetY) {
    const bgColor = node.props.bgColor;
    if (bgColor) {
      const {
        pixelRatio
      } = this.config;
      const {
        context
      } = this;
      const {
        width = 0,
        height = 0
      } = node.props.size || {};
      context.save();
      context.beginPath();
      context.fillStyle = bgColor;
      context.rect(offsetX * pixelRatio, offsetY * pixelRatio, width * pixelRatio, height * pixelRatio);
      context.fill();
      context.restore();
      context.closePath();
    }
  }

  // 两种调用入口（节点 / 裸文本）共用同一套对齐与像素换算，
  // 避免两处实现漂移导致节点文字与内联文字位置不一致。
  drawTextAt(text, offsetX, offsetY, size) {
    const {
      context
    } = this;
    const {
      pixelRatio
    } = this.config;
    const {
      textAlign,
      textBaseline
    } = context;
    const {
      width = 0,
      height = 0
    } = size || {};
    if (textAlign === "center") {
      offsetX += width / 2;
    }
    if (textBaseline === "middle") {
      offsetY += height / 2;
    }
    context.fillText(text, offsetX * pixelRatio, offsetY * pixelRatio);
  }
  drawText(node, offsetX, offsetY) {
    const {
      text,
      size
    } = node.props;
    this.drawTextAt(text, offsetX, offsetY, size);
  }
  drawTextPrimitiv(text, offsetX, offsetY, node) {
    this.drawTextAt(text, offsetX, offsetY, node.props.size);
  }
  drawLineGradient(node, offsetX, offsetY) {
    const {
      lineGradient
    } = node.props;
    const {
      pixelRatio
    } = this.config;
    if (lineGradient) {
      const {
        context
      } = this;
      const {
        width: screenWidth = 13
      } = this.config;
      context.fillStyle = lineGradient;
      // 原来硬编码 2000px；按屏幕宽度算，换分辨率也不会画到画布外。
      context.fillRect(offsetX * pixelRatio, offsetY * pixelRatio, Math.max(0, (screenWidth - offsetX) * pixelRatio),
      // 渐变高度按一个逻辑格算，不再硬编码 32px；换 pixelRatio 也不会
      // 出现渐变只覆盖半格或溢出。
      pixelRatio);
    }
  }
}

// 轻量粒子层：坐标用地图格，绘制交给宿主图层（节点 props.particleLayer）。
// 地图容器内的元素（图块、人物、粒子）都在同一坐标系里，粒子因此不会
// 盖到对话、弹窗、消息这些后渲染的上层 UI 上。
// 只做加色小方块，不引入图片资源，避免拖慢 60fps。
const MAX_PARTICLES = 200;
class Particles {
  constructor() {
    this.items = [];
  }
  emit(x, y, options = {}) {
    const {
      count = 8,
      color = "#ffd54a",
      speed = 1.6,
      life = 420,
      size = 0.12,
      gravity = 0
    } = options;
    for (let i = 0; i < count && this.items.length < MAX_PARTICLES; i++) {
      const angle = Math.PI * 2 * i / count + Math.random() * 0.4;
      const v = speed * (0.5 + Math.random() * 0.6);
      this.items.push({
        x: x + 0.5,
        y: y + 0.5,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v,
        life,
        maxLife: life,
        color,
        size,
        gravity
      });
    }
  }
  update(deltaMs) {
    const dt = Math.min(deltaMs, 100) / 1000;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const p = this.items[i];
      p.life -= deltaMs;
      if (p.life <= 0) {
        this.items.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
    }
  }

  // 粒子坐标与地图图块同一坐标系（格）。offsetX/offsetY 是承载图层
  // （地图容器）在屏幕上的格偏移，必须叠加——否则整簇粒子会整体偏左 5 格。
  draw(context, pixelRatio, offsetX = 0, offsetY = 0) {
    if (!this.items.length) {
      return;
    }
    context.save();
    for (const p of this.items) {
      context.globalAlpha = Math.max(0, p.life / p.maxLife);
      context.fillStyle = p.color;
      const s = Math.max(1, p.size * pixelRatio);
      context.fillRect((offsetX + p.x) * pixelRatio - s / 2, (offsetY + p.y) * pixelRatio - s / 2, s, s);
    }
    context.restore();
  }
  clear() {
    this.items = [];
  }
}

// 离屏节点缓存的键数量上限，超了按插入顺序淘汰最老的
const MAX_NODE_CACHE = 160;
class Render extends Draw {
  constructor(config, $loader) {
    super();
    this.config = config.screen;
    this.$loader = $loader;
    // 粒子层 + 静态节点离屏缓存 + 可选光照（由 Game 每帧设置 light 源）。
    this.particles = new Particles();
    this.$nodeCache = new Map();
    this.$lightCache = null;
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
    const {
      el
    } = this.config;
    const canvas = document.createElement("canvas");
    this.canvas = canvas;
    this.context = canvas.getContext("2d");
    const dom = document.querySelector(el || "#game") || document.body;
    dom && dom.appendChild(this.canvas);

    // 全屏画布：后备缓冲按窗口的物理像素分配，游戏内部仍用「格 × pixelRatio」
    // 的设计坐标绘制，每帧靠 setTransform 等比缩放并居中。这样 SVG 图集以
    // 物理分辨率重绘（真正清晰），而所有绘制/命中逻辑无需改动。
    this.resizeCanvas();
    window.addEventListener("resize", () => this.resizeCanvas());
  }

  // 设计尺寸 = 格数 × pixelRatio（逻辑坐标系，固定不变）
  getDesignSize() {
    const {
      pixelRatio = 32,
      width = 13,
      height = 13
    } = this.config;
    return {
      width: width * pixelRatio,
      height: height * pixelRatio
    };
  }
  resizeCanvas() {
    this.config;
    const design = this.getDesignSize();
    const dpr = window.devicePixelRatio || 1;
    // 竖屏（CSS 把 #game 旋转 90°）时容器宽高互换，与 index.html 的 media query 一致。
    const portrait = window.innerWidth < 575;
    const cssW = portrait ? window.innerHeight : window.innerWidth;
    const cssH = portrait ? window.innerWidth : window.innerHeight;
    const bw = Math.max(1, Math.round(cssW * dpr));
    const bh = Math.max(1, Math.round(cssH * dpr));
    this.canvas.width = bw;
    this.canvas.height = bh;
    const scale = Math.min(bw / design.width, bh / design.height);
    this.viewport = {
      scale,
      offsetX: (bw - design.width * scale) / 2,
      offsetY: (bh - design.height * scale) / 2
    };
    // 改 canvas.width/height 会重置 2d 上下文状态，必须重设基础样式。
    // 先清影子缓存再写基础样式：缓存与上下文状态保持一致。
    this.$styleCache && this.$styleCache.clear();
    this.mergeStyle(baseStyle);
    // 离屏节点缓存按 pixelRatio 生成，尺寸变化后丢弃重建。
    this.$nodeCache.clear();
    this.$lightCache = null;
  }
  mergeStyle(style) {
    // 只写「值真的变了」的键：fillStyle/font 每次赋值都会触发解析，
    // 每帧对同一 style 对象重复 assign 是纯浪费（实测 mergeStyle 是热点）。
    // 用影子缓存比较，不读 context getter（getter 返回规范化值，误判为变化）。
    let cache = this.$styleCache;
    if (!cache) {
      cache = this.$styleCache = new Map();
    }
    const context = this.context;
    for (const key in style) {
      const value = style[key];
      if (cache.get(key) !== value) {
        cache.set(key, value);
        context[key] = value;
      }
    }
  }
  drawNode(node, offsetX, offsetY, offsetParent) {
    // 标记 cacheKey 的静态节点只绘制一次到离屏 canvas，之后直接贴图。
    // key 里带上图片就绪状态：首帧图没到就缓存空图，图到后自动换缓存。
    if (node.props && node.props.cacheKey && this.drawCachedNode(node, offsetX, offsetY)) {
      return;
    }
    const {
      context
    } = this;
    // 只有会改写上下文状态的节点才需要 save/restore 配对：
    // mergeStyle 会改 globalAlpha/font/fillStyle，lineGradient 会改 fillStyle；
    // 贴图/纯文字不改状态，省掉每格一次的 save/restore（169 格 × 每帧，
    // 实测 context.save 自身就是上百毫秒的热点）。
    const stateful = !!(node.props && (node.props.style || node.props.lineGradient));
    if (!stateful) {
      this.paintNode(node, offsetX, offsetY, offsetParent);
      return;
    }
    context.save();
    // 任一子节点绘制抛错都必须 restore：Engine 帧循环会吞掉异常继续下一帧，
    // 若 state 栈只压不弹，之后的 globalAlpha/font/fillStyle 会逐帧串色并无限增长。
    try {
      this.paintNode(node, offsetX, offsetY, offsetParent);
    } finally {
      context.restore();
      // restore 会回滚块内的样式赋值，影子缓存却仍记着「已写入」；
      // 不清空的话下一帧同款样式被误判为未变化而跳过赋值，实际画出来的
      // 是回滚后的旧状态（FPS 文字 textBaseline=top 因此失效，按 middle
      // 画在 y=0 只露出下半截）。清空让下一个样式块全量重写，每帧多几十
      // 次字符串赋值，可忽略。
      this.$styleCache && this.$styleCache.clear();
    }
  }
  paintNode(node, offsetX, offsetY, offsetParent) {
    const {
      children,
      props
    } = node;
    if (props) {
      const {
        style,
        image,
        text,
        border,
        bgImage,
        bgColor,
        lineGradient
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
    children.forEach(child => this.renderAnything(child, offsetX, offsetY, node));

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
    const {
      cacheKey,
      size,
      bgImage
    } = node.props;
    const {
      width = 0,
      height = 0
    } = size || {};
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
      const liveStyleCache = this.$styleCache;
      this.context = ctx;
      // 离屏上下文状态独立，mergeStyle 影子缓存不能与主画布共用，
      // 否则离屏绘制会污染主画布的「已设置值」记录，导致主画布跳过必要赋值。
      this.$styleCache = new Map();
      try {
        ctx.save();
        this.paintNode(node, 0, 0, null);
        ctx.restore();
      } finally {
        this.context = liveContext;
        this.$styleCache = liveStyleCache;
      }
      entry = canvas;
      this.$nodeCache.set(key, entry);
      // 缓存按「cacheKey|尺寸|图是否就绪」分键，楼层/场景切多了键会一直涨，
      // 每份都是一张离屏 canvas。超过上限就丢最早插入的（Map 保持插入顺序），
      // 误删的代价只是下一帧重画一次。
      if (this.$nodeCache.size > MAX_NODE_CACHE) {
        this.$nodeCache.delete(this.$nodeCache.keys().next().value);
      }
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
      createdNode.forEach(child => this.renderAnything(child, offsetX, offsetY, offsetParent));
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
    const light = this.light;
    const cx = (offsetX + light.x + 0.5) * pixelRatio;
    const cy = (offsetY + light.y + 0.5) * pixelRatio;
    const radius = (light.radius || 4) * pixelRatio;
    const darkness = light.darkness == null ? 0.5 : light.darkness;
    // 光照源/半径/暗角/容器偏移不变时复用渐变：每帧 createRadialGradient 与
    // rgba 字符串拼接是纯浪费，勇士静止时光照参数一帧都没变。渐变中心在构造时
    // 固化，容器偏移也必须进缓存 key，避免地图平移后复用到旧中心。
    const cache = this.$lightCache;
    if (!cache || cache.ox !== offsetX || cache.oy !== offsetY || cache.x !== light.x || cache.y !== light.y || cache.radius !== light.radius || cache.darkness !== darkness) {
      const gradient = this.context.createRadialGradient(cx, cy, radius * 0.15, cx, cy, radius);
      gradient.addColorStop(0, "rgba(0,0,0,0)");
      gradient.addColorStop(1, `rgba(0,0,0,${darkness})`);
      this.$lightCache = {
        ox: offsetX,
        oy: offsetY,
        x: light.x,
        y: light.y,
        radius: light.radius,
        darkness,
        gradient
      };
    }
    // 自带 save/restore：fillStyle 是状态改写，容器节点可能不再包 save/restore
    // （无 style 的节点走快路径），必须自己恢复，否则渐变会泄漏给后续兄弟层文字。
    this.context.save();
    try {
      this.context.fillStyle = this.$lightCache.gradient;
      // 用设计尺寸而非 canvas.width（物理像素），否则在 setTransform 下会被二次放大。
      const design = this.getDesignSize();
      this.context.fillRect(0, 0, design.width, design.height);
    } finally {
      this.context.restore();
    }
  }
  render(createdNode) {
    const now = performance.now();
    const delta = now - this.$lastFrameTime;
    this.$lastFrameTime = now;
    this.particles.update(delta);
    // 清屏必须在单位变换下做，覆盖整个后备缓冲（含留黑边区域）。
    this.context.setTransform(1, 0, 0, 1, 0, 0);
    this.clearRect();
    // 之后所有绘制都按「设计坐标 × scale + offset」映射：游戏内部仍是
    // 23×13 格、pixelRatio=32 的坐标系，不用关心窗口实际多大。
    const {
      scale,
      offsetX,
      offsetY
    } = this.viewport;
    this.context.setTransform(scale, 0, 0, scale, offsetX, offsetY);
    this.renderAnything(createdNode, 0, 0, null);
  }
}

const FETCH_TIMEOUT_MS = 10000;

// fetch 只在网络层失败时 reject，HTTP 404/500 会正常 resolve；更关键的是
// 挂起的请求永远不会落地，Loader.loading 就永远为 true，加载页卡死。
// 统一加超时并清掉定时器，失败交给 Loader.fail 推进进度。
function fetchWithTimeout(url) {
  if (typeof AbortController === 'undefined') {
    return fetch(url);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  const clear = () => clearTimeout(timer);
  return fetch(url, {
    signal: controller.signal
  }).then(response => {
    clear();
    return response;
  }, error => {
    clear();
    throw error;
  });
}

// label 只用于告警定位（哪个资源表列数对不上），不改变解析结果。
const formatText = (text, label = '') => {
  const o = Object.create(null);
  const dataArray = text.split(/\r?\n/);
  const keys = dataArray.shift().split(',');
  let widthWarned = false;
  dataArray.forEach((row, index) => {
    if (!row.trim() || row.startsWith('//') || row.startsWith('#')) {
      return;
    }
    const properties = row.split(',');
    const [id] = properties;
    const item = {
      sy: index
    };
    // 只有 special 这类约定好的多值列才合并多余列。其他表多出来的列
    // 是表头/数据错位，合并会生成 "0," 这种脏值且静默掩盖错误：
    // 改为丢弃多余列，并对每张表只告警一次。
    const mergeExtra = properties.length > keys.length && keys[keys.length - 1] === 'special';
    if (properties.length > keys.length && !mergeExtra && !widthWarned) {
      widthWarned = true;
      console.warn(`[formatText] ${label} 第 ${index + 2} 行有 ${properties.length} 列、表头只有 ${keys.length} 列，多余列已忽略`);
    }
    keys.forEach((key, i) => {
      const value = mergeExtra && i === keys.length - 1 ? properties.slice(i).join(',') : properties[i];
      if (!value) {
        return;
      }
      if (['id', 'name', 'type'].includes(key)) {
        item[key] = value;
      } else {
        item[key] = isNaN(value) ? value : Number(value);
      }
    });
    o[id] = item;
  });
  return o;
};
const loadImage = (src, callback) => {
  return new Promise(function (resolve, reject) {
    const img = new Image();
    img.addEventListener('load', () => {
      callback && callback(src, img);
      resolve(img);
    });
    img.addEventListener('error', () => reject(img));
    img.src = src;
  });
};
const loadSound = (src, callback) => {
  const audio = new Audio();
  audio.addEventListener('canplay', () => {
    callback && callback(src, audio);
  });
  // error 时不能把 audio 当作 (src, el) 回调：原写法 callback(audio)
  // 会让 el 变成 undefined，进而在 Sound.control 里 el.loop 赋值崩溃。
  // 传 (src, null) 让调用方自行降级。
  audio.addEventListener('error', () => callback && callback(src, null));
  audio.src = src;
  return audio;
};
function loadJSON(url) {
  return fetchWithTimeout(url).then(data => data.json());
}
function loadText(url) {
  return fetchWithTimeout(url).then(data => data.text()).then(data => formatText(data, url));
}

// 缺图重试冷却：绘制时会对缺图每帧调用 loadImageByName，若失败后立刻放行
// 重试就会变成每帧一次 404。冷却期内直接 reject（调用方已有 catch），
// 超时后允许再试一次，服务器恢复后图片仍能自动补上。
const IMAGE_RETRY_MS = 3000;

// 图集几何缺省兜底：cell 格边长、frames 横向帧数。每类精灵的实际几何
// 由 config.resource.spriteLayout 按类型名注入，引擎不写死具体类型。
const DEFAULT_SPRITE_LAYOUT = {
  cell: 32,
  frames: 1
};

// JSON 资源桶的目录前缀：kind 是引擎内部分桶名，目录前缀集中在此收敛，
// 方法里不再散落硬编码路径。新增一类 JSON 资源时只改这张表。
const JSON_DIR = {
  maps: "Maps",
  shops: "Shops",
  data: "Data"
};

// 资源目录前缀：图片 / 单体精灵 / 字体 / 文本表。
const DIR = {
  image: "Image",
  sprite: "Sprite",
  font: "Fonts",
  data: "Data"
};
class Loader {
  #resource = Object.create(null);
  #pendingImages = Object.create(null);
  #failedImages = Object.create(null);
  // dat 表加载 promise：单体 SVG 合成路径要等它给出行序（sy）
  #spriteTables = Object.create(null);
  // 声音实例由 Engine 注入：首屏进度条需要把批量预加载的声音也计入 total/loaded。
  #sound = null;
  constructor() {
    this.loaded = 0;
    this.total = 0;
    this.loading = true;
    // 进度条代次：只在首屏资源 / 换层地图加载时递增，
    // 避免打开商店列表时把游戏闪切到 Loading 场景。
    this.generation = 0;
    // 资源代次：按资源键单独记录，保证并发加载多个商店都能落地，
    // 同时同一键的旧请求不会覆盖新请求。
    this.requestId = 0;
    this.latestRequest = Object.create(null);
    this.#resource.maps = Object.create(null);
    this.#resource.shops = Object.create(null);
    this.#resource.image = Object.create(null);
    this.#resource.sprites = Object.create(null);
    // mapping 也必须预初始化：加载失败时 transform 会读 getResource("mapping")[id]，
    // undefined 会让每帧渲染前抛错，画布永久空白。
    this.#resource.mapping = Object.create(null);
  }
  init(config) {
    this.config = config;
    const gen = this.beginLoad();
    this.loadMapping(gen);
    this.loadImage(gen);
    this.loadSprite(gen);
    this.loadSound(gen);
    // 字体已由 ensureFontLoaded 在其余资源批次之前单独加载就绪，这里不再重复计入进度。
    // 地图与商店 JSON 一并计入首屏进度：外网请求 RTT 高，若是后台悄悄下，
    // 进度条先到 100% 而进层时再卡一次，观感就是「进游戏还转圈」。
    // 计入 total/loaded 后，进度条读完即代表全部资源就绪。
    this.loadMaps(this.preloadMapIds(), gen);
    this.loadShops(undefined, gen);
  }

  // 主字体（站酷快乐体完整 TTF）前置加载：在其余资源批次与首帧渲染之前单独
  // 拉取并注册，返回 Promise；失败/不支持都兜底 resolve，不让启动卡死。
  // 不进首屏 total/loaded 进度，避免 Loading 页等字体这一步被计入资源进度条。
  ensureFontLoaded(config) {
    if (config) this.config = config;
    const cfg = this.config && this.config.resource && this.config.resource.fonts;
    if (!cfg || cfg.load === false || !cfg.url) {
      return Promise.resolve();
    }
    const unsupported = typeof document === "undefined" || !document.fonts || typeof FontFace === "undefined";
    if (unsupported) {
      console.error("[Loader] 环境不支持 FontFace，主字体使用兜底字体");
      return Promise.resolve();
    }
    return fetch(`${DIR.font}/${cfg.url}`).then(res => {
      if (!res.ok) {
        throw new Error(`font http ${res.status}`);
      }
      return res.arrayBuffer();
    }).then(buffer => {
      const face = new FontFace(FONT_FAMILY_NAME, buffer);
      return face.load().then(() => document.fonts.add(face));
    }).catch(error => {
      console.error("[Loader] 主字体加载失败，使用兜底字体", error);
    });
  }

  // 首屏要预读的地图：楼层清单（罗盘/楼层列表用，不含特殊地图）
  // + config 里额外声明的过场地图（序章、结局等不参与罗盘的地图）。
  preloadMapIds() {
    const floors = this.config && this.config.save && this.config.save.floors || [];
    const extra = this.config && this.config.resource && this.config.resource.preloadMaps || [];
    return floors.concat(extra.filter(id => floors.indexOf(id) === -1));
  }
  attachSound(sound) {
    this.#sound = sound;
  }

  // 开一批带进度条资源的加载：重置进度并让在途的旧回调失效
  beginLoad() {
    this.generation++;
    this.loaded = 0;
    this.total = 0;
    this.loading = true;
    return this.generation;
  }
  isCurrent(gen) {
    return gen === this.generation;
  }
  startRequest(kind, id) {
    const key = `${kind}:${id}`;
    const token = ++this.requestId;
    this.latestRequest[key] = token;
    return {
      key,
      token
    };
  }
  isLatest({
    key,
    token
  }) {
    return this.latestRequest[key] === token;
  }
  getLoading() {
    return this.loading;
  }
  getResource(name) {
    return this.#resource[name];
  }
  checkStatus() {
    if (this.loaded >= this.total) {
      this.loading = false;
    }
  }

  // 失败也要推进 loaded，否则 loaded 永远追不上 total。
  // 原实现直接置 loading=false 却不加 loaded：进度条状态与 UI 场景不一致，
  // 后续成功回调再 checkStatus 时可能被误判。与图片失败的兜底保持一致。
  fail(gen, label, error) {
    if (gen !== undefined && this.isCurrent(gen)) {
      this.loaded++;
      this.checkStatus();
    }
    console.error(`[Loader] ${label} 加载失败`, error);
  }

  // 单张图片按需加载并去重；绘制时缺图兜底也走这里，
  // 不能调用无参的 loadImage()（那会重新加载配置里的所有图片）。
  loadImageByName(name, gen, base = DIR.image, key = name) {
    // pending / 资源 / 失败记录全部按 base+key 区分：Image/foo 与 Sprite/foo
    // 是两张不同的图，共用裸 key 会互相顶替。
    const cacheKey = `${base}/${key}`;
    const cached = this.#resource.image[cacheKey];
    if (cached) {
      return Promise.resolve(cached);
    }
    const failedAt = this.#failedImages[cacheKey];
    if (failedAt && Date.now() - failedAt < IMAGE_RETRY_MS) {
      return Promise.reject(new Error(`图片 ${base}/${name} 加载失败，冷却中`));
    }
    if (!this.#pendingImages[cacheKey]) {
      // 资源键与文件均为矢量 SVG：名字不带后缀时统一补 .svg；
      // sprite 单体传入时已自带 .svg，不再二次处理。
      const fileName = /\.svg$/i.test(name) ? name : `${name}.svg`;
      this.#pendingImages[cacheKey] = loadImage(`${base}/${fileName}`).then(img => {
        this.#resource.image[cacheKey] = img;
        delete this.#pendingImages[cacheKey];
        delete this.#failedImages[cacheKey];
        return img;
      }).catch(error => {
        delete this.#pendingImages[cacheKey];
        this.#failedImages[cacheKey] = Date.now();
        if (gen === undefined || this.isCurrent(gen)) {
          console.error(`[Loader] 图片 ${base}/${name} 加载失败`, error);
        }
        throw error;
      });
    }
    return this.#pendingImages[cacheKey];
  }
  loadMapping(gen) {
    this.config.resource.mapping.forEach(name => {
      this.total++;
      loadText(`${DIR.data}/${name}`).then(data => {
        if (!this.isCurrent(gen)) {
          return;
        }
        this.#resource.mapping = data;
        this.loaded++;
        this.checkStatus();
      }).catch(error => this.fail(gen, `${DIR.data}/${name}`, error));
    });
  }
  loadImage(gen) {
    // 矢量图片：images 列表为不带后缀的基名（如 Characters/hero），实际加载
    // Image/<name>.svg，栅格化 rasterScale 倍后写回同名资源键——消费方的
    // image="Characters/hero" 与 Draw 抽帧逻辑都无需改动。
    // 已无位图回退：失败只告警并推进进度，不让 loading 卡死。
    const rasterScale = this.config.resource.vectorRasterScale || 2;
    this.config.resource.images.forEach(name => {
      this.total++;
      loadImage(`${DIR.image}/${/\.svg$/i.test(name) ? name : `${name}.svg`}`).then(img => {
        if (rasterScale > 1) {
          try {
            const canvas = document.createElement("canvas");
            const sw = img.naturalWidth || img.width;
            const sh = img.naturalHeight || img.height;
            canvas.width = Math.max(1, Math.round(sw * rasterScale));
            canvas.height = Math.max(1, Math.round(sh * rasterScale));
            canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
            // 标记倍率供 Draw.drawImage 换算抽帧源坐标；目标尺寸不变。
            canvas.$rasterScale = rasterScale;
            this.#resource.image[`Image/${name}`] = canvas;
          } catch (error) {
            // 栅格化失败继续用原始 SVG（慢但能显示），不让整批加载卡死。
            console.warn(`[Loader] 矢量图片 ${name} 预栅格化失败，使用原始 SVG`, error);
            this.#resource.image[`Image/${name}`] = img;
          }
        } else {
          this.#resource.image[`Image/${name}`] = img;
        }
        if (!this.isCurrent(gen)) {
          return;
        }
        this.loaded++;
        this.checkStatus();
      }).catch(error => {
        // 无回退资源：失败也要推进进度，否则 loaded 永远追不上 total 卡在加载页。
        console.error(`[Loader] 矢量图片 ${name} 加载失败`, error);
        if (this.isCurrent(gen)) {
          this.loaded++;
          this.checkStatus();
        }
      });
    });
  }

  // 单体 SVG 加载路径：Sprite/<type>/<id>.svg（每个 sprite 一个文件），
  // 全部就绪后按图集布局合成 rasterScale 倍离屏图集 canvas。
  // 已无图集/PNG 回退：任一单体失败即本类型加载失败。
  async loadIndividualAtlas(name, gen, rasterScale) {
    const layout = (this.config.resource.spriteLayout || {})[name] || DEFAULT_SPRITE_LAYOUT;
    if (!this.#spriteTables[name]) {
      throw new Error(`no dat table for ${name}`);
    }
    const table = await this.#spriteTables[name];
    const rows = Object.keys(table).map(id => ({
      id,
      sy: table[id].sy || 0
    })).sort((a, b) => a.sy - b.sy);
    const {
      cell,
      frames
    } = layout;
    const images = await Promise.all(rows.map(row => this.loadImageByName(`${name}/${row.id}.svg`, gen, "Sprite", `${name}/${row.id}`)));
    // 关键：SVG 必须在加载时一次性栅格化到离屏 canvas，不能每帧直接 drawImage SVG。
    // 浏览器每次对 SVG 做 9 参数抽帧都会重新栅格化整张矢量图（animates 1887 条
    // path、icons 1736 条），实测把地图帧耗时从 1.4ms 拖到 17ms（约 20fps）。
    // 预栅格化到 2x 后每帧只是位图抽帧，帧率回到 PNG 水平，且矢量放大 2x 后
    // 画到缩放的物理画布上仍是高清。rasterScale 可在 config 调整，<=1 关闭。
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(frames * cell * rasterScale));
    canvas.height = Math.max(1, Math.round(rows.length * cell * rasterScale));
    const ctx = canvas.getContext("2d");
    images.forEach((img, i) => {
      ctx.drawImage(img, 0, Math.round(rows[i].sy * cell * rasterScale), canvas.width, Math.round(cell * rasterScale));
    });
    // 标记倍率供 Draw.drawImage 换算抽帧源坐标；$composed 供调用方跳过重复栅格化。
    canvas.$rasterScale = rasterScale;
    canvas.$composed = true;
    this.#resource.image[`Sprite/${name}`] = canvas;
    return canvas;
  }
  loadSprite(gen) {
    // 单体 sprite：加载 Sprite/<type>/<id>.svg 全量单体并按图集布局
    // 合成图集画布；已无整图集/PNG 回退。
    const rasterScale = this.config.resource.vectorRasterScale || 2;
    this.config.resource.sprites.forEach(name => {
      // dat 表先行加载并存 promise：单体路径需要它的行序（sy）来合成图集。
      this.total++;
      this.#spriteTables[name] = loadText(`${DIR.sprite}/${name}.dat`).then(data => {
        // 不做 isCurrent 门控：换层 beginLoad 会递增 generation，
        // 但 dat 表是全局资源，必须无条件落地，否则首屏点击「开始」快时
        // 单体合成拿不到表（曾因此整体回退整图集）。
        this.#resource.sprites[name] = data;
        this.loaded++;
        this.checkStatus();
        return data;
      }).catch(error => {
        this.fail(gen, `${DIR.sprite}/${name}.dat`, error);
        throw error;
      });
      this.total++;
      const progress = () => {
        if (this.isCurrent(gen)) {
          this.loaded++;
          this.checkStatus();
        }
      };
      // 图集在 Sprite/ 目录，资源键仍用 type（如 enemys）供 EventBlock 取图
      this.loadIndividualAtlas(name, gen, rasterScale).then(() => {
        // 单体合成路径已在 loadIndividualAtlas 内直接写入资源（$composed）。
        progress();
      }).catch(error => {
        // 无回退资源：失败必须推进进度防止 loading 卡死，错误已由
        // loadImageByName 打印具体文件。
        console.error(`[Loader] ${name} 单体 SVG 合成失败`, error);
        progress();
      });
    });
  }

  // 通用 JSON 桶批量预载：按 kind 取缓存桶，ids 为空用 fallback 清单；
  // counted 时每张计入首屏进度，失败只告警不阻断其余。maps/shops/data 共用。
  preloadJson(kind, ids, gen, fallback) {
    const list = Array.isArray(ids) && ids.length ? ids : fallback || [];
    const bucket = this.#resource[kind] || (this.#resource[kind] = Object.create(null));
    const counted = gen !== undefined && this.isCurrent(gen);
    const pending = list.filter(id => id && !bucket[id]).map(id => {
      const url = `${JSON_DIR[kind]}/${id}.json`;
      if (counted) {
        this.total++;
      }
      return this.fetchInto(kind, id, url).then(data => {
        if (counted && this.isCurrent(gen)) {
          this.loaded++;
          this.checkStatus();
        }
        return data;
      }).catch(error => {
        this.fail(counted ? gen : undefined, url, error);
      });
    });
    return Promise.all(pending).then(() => bucket);
  }

  // 批量预载楼层地图：清单默认取 preloadMapIds()（楼层 + 过场地图）。
  loadMaps(ids, gen) {
    return this.preloadJson("maps", ids, gen, this.preloadMapIds());
  }

  // 批量预载商店：清单默认取 config.save.allShops，也可传入 ids 覆盖。
  loadShops(ids, gen) {
    const fallback = this.config && this.config.save && this.config.save.allShops || [];
    return this.preloadJson("shops", ids, gen, fallback);
  }

  // 首屏批量预加载全部声音：把 config.resource.sounds 清单逐条解码并缓存进
  // Sound 实例，计入首屏进度条；之后 play 直接复用缓存，不再临场下载。
  loadSound(gen) {
    const list = this.config.resource.sounds || [];
    if (!this.#sound || !list.length) {
      return;
    }
    this.total += list.length;
    const finish = () => {
      if (this.isCurrent(gen)) {
        this.loaded++;
        this.checkStatus();
      }
    };
    this.#sound.preload(list).then(() => list.forEach(finish)).catch(() => list.forEach(finish));
  }
  loadMap(id) {
    // 首屏已批量预读过整张表时直接命中缓存：外网 RTT 下每次上下楼都重发一次
    // JSON 请求并无意义（地图是静态资源，同一局内不会变）。
    const cached = this.#resource.maps[id];
    if (cached) {
      return Promise.resolve(cached);
    }
    const gen = this.beginLoad();
    const request = this.startRequest("maps", id);
    this.total++;
    return loadJSON(`${JSON_DIR.maps}/${id}.json`).then(data => {
      if (this.isLatest(request)) {
        this.#resource.maps[id] = data;
      }
      if (this.isCurrent(gen)) {
        this.loaded++;
        this.checkStatus();
      }
      return data;
    }).catch(error => {
      this.fail(gen, `${JSON_DIR.maps}/${id}.json`, error);
      throw error;
    });
  }

  // 无进度条的按需 JSON 请求统一走这里：按 kind 做代次控制、
  // 只在仍是最新请求时写入对应资源桶。
  // kind 同时决定 token 命名空间与资源桶，避免不同用途用同一 id 时互相顶掉
  // （原 loadJSON 用 "maps" 命名空间写 maps 桶，会和 loadMapMeta 的楼层名请求碰撞）。
  fetchInto(kind, id, url) {
    const request = this.startRequest(kind, id);
    return loadJSON(url).then(data => {
      if (this.isLatest(request)) {
        const bucket = this.#resource[kind] || (this.#resource[kind] = Object.create(null));
        bucket[id] = data;
      }
      return data;
    }).catch(error => {
      this.fail(undefined, url, error);
      throw error;
    });
  }

  // 商店不存在 Loading 场景，不重置进度也不置 loading，
  // 只做按 key 的请求代次控制。
  loadShop(id) {
    return this.fetchInto("shops", id, `${JSON_DIR.shops}/${id}.json`);
  }

  // 只取地图元信息（如中文楼层名），不触发进度条/Loading 场景。
  // 楼层列表需要显示 27 层的名字，走 loadMap 会闪 Loading 并切地图。
  loadMapMeta(id) {
    return this.fetchInto("maps", id, `${JSON_DIR.maps}/${id}.json`);
  }

  // Data 目录的配置 JSON（如 rules.json）。用独立 "data" 桶，
  // 与地图请求彻底隔离。
  loadJSON(id) {
    return this.fetchInto("data", id, `${JSON_DIR.data}/${id}.json`);
  }
  loadConfig() {
    return loadJSON("config.json");
  }
}

class Sound {
  constructor(config) {
    this.config = config;
    this.sounds = Object.create(null);
    // 每个音频键的最新控制指令。未就绪音频的 canplay 回调读这里，
    // 而不是闭包捕获创建时的 control，避免 pause 后声音复活。
    this.pendingControl = Object.create(null);
    // 每个音频键最近一次 play 的时刻，用于丢掉 50ms 内的重复触发
    this.$lastPlayAt = Object.create(null);
    this.enabled = {
      bgm: true,
      se: true
    };
  }

  // 设置面板用：关闭某类声音时立即停掉正在播放的音频
  setEnabled(type, enabled) {
    this.enabled[type] = !!enabled;
    if (!this.enabled[type]) {
      Object.keys(this.sounds).forEach(key => {
        if (key.indexOf(`${type}/`) === 0) {
          const audio = this.sounds[key];
          audio && audio.pause();
          delete this.sounds[key];
          delete this.pendingControl[key];
        }
      });
    }
  }
  control(type, name, control) {
    if (!name) {
      return null;
    }
    const key = `${type}/${name}`;
    // 无论音频是否已就绪，都把最新指令记下来供 canplay 回调读取
    this.pendingControl[key] = control;
    let audio = this.sounds[key];
    if (audio) {
      // 复用已缓存的音频，否则每次播放都 new Audio，旧对象无法统一停掉
      audio.loop = type === 'bgm';
      if (control === 'play') {
        // 连打（拾取/快速战斗/连续脚步）会在同一音频还没播完时反复
        // currentTime=0 + play()，Windows 上会触发解码/输出重置，主线程
        // 跟着抖一下。50ms 内的重复播放直接丢掉，观感上就是一串音效的
        // 第一响，不会听成卡顿。
        const now = Date.now();
        const last = this.$lastPlayAt[key] || 0;
        if (now - last < 50) {
          return audio;
        }
        this.$lastPlayAt[key] = now;
        // 只有播到中途才需要显式回零：未开始（currentTime=0）或已播完
        // （ended）的音频 play() 本身就会从头放，Windows 上多余的 seek
        // 会触发解码/输出重置（实测 5~15ms），正是拾取/战斗瞬间的卡顿源。
        if (!audio.ended && audio.currentTime > 0) {
          try {
            audio.currentTime = 0;
          } catch (e) {}
        }
      }
      const p = audio[control]();
      p && p.catch && p.catch(() => {});
      return audio;
    }
    audio = loadSound(`Sound/${type}/${name}`, (src, el) => {
      // stopAll 会删掉缓存；已被清理的加载回调不能再 start 播放，
      // 否则换层后上一层 BGM 会在 canplay 时复活。
      if (this.sounds[key] !== audio) {
        return;
      }
      if (!el) {
        // 加载失败（error 回调传 null）：清掉坏对象，下次 play 能重新下载重试。
        // 原实现把它留在缓存里，之后每次 play 都复用这个加载失败的 Audio，
        // 永远静默且不会重试。
        delete this.sounds[key];
        delete this.pendingControl[key];
        return;
      }
      el.loop = type === 'bgm';
      // 读最新指令：若期间调用了 pause，这里就是 'pause' 而非创建时的 'play'
      const cmd = this.pendingControl[key] || control;
      if (cmd === 'play') {
        this.$lastPlayAt[key] = Date.now();
      }
      const p = el[cmd]();
      p && p.catch && p.catch(() => {});
    });
    this.sounds[key] = audio;
    return audio;
  }
  play(type, name) {
    if (this.enabled[type] === false) {
      return null;
    }
    return this.control(type, name, 'play');
  }

  // 只解码并缓存一条声音，不主动播放。供首屏预加载使用；
  // 命中已有缓存直接返回，未就绪的 Audio 仍走 canplay / error 回调落地。
  ensureCached(type, name) {
    return new Promise(resolve => {
      if (!type || !name) {
        return resolve();
      }
      const key = `${type}/${name}`;
      if (this.sounds[key]) {
        return resolve(this.sounds[key]);
      }
      const audio = loadSound(`Sound/${type}/${name}`, (src, el) => {
        // 加载期间缓存已被清理（stopAll / 关闭该类声音）：不要再落地到桶里。
        if (this.sounds[key] !== audio) {
          return resolve();
        }
        if (!el) {
          delete this.sounds[key];
          delete this.pendingControl[key];
          return resolve();
        }
        el.loop = type === 'bgm';
        resolve(el);
      });
      this.sounds[key] = audio;
    });
  }

  // 首屏批量预加载：清单条目形如 "bgm/area1.mp3"，拆成 type/name 后逐条缓存。
  // 单条失败不影响其余声音，全部就绪（或失败）后 resolve。
  preload(soundList) {
    const jobs = (Array.isArray(soundList) ? soundList : []).map(entry => {
      const slash = entry.indexOf('/');
      const type = slash > 0 ? entry.slice(0, slash) : 'se';
      const name = entry.slice(slash + 1);
      return this.ensureCached(type, name).catch(() => {});
    });
    return Promise.all(jobs);
  }

  // 停一个声音不应触发下载：未缓存时 control 会新建 Audio 并设置 src，
  // 那等于为了 pause 而发起一次无用的网络请求。这里先查缓存再操作。
  pause(type, name) {
    if (!name) {
      return null;
    }
    const audio = this.sounds[`${type}/${name}`];
    if (!audio) {
      return null;
    }
    return this.control(type, name, 'pause');
  }

  // 切换地图/回标题：停掉所有正在播放或尚未加载完成的声音
  stopAll() {
    Object.keys(this.sounds).forEach(key => {
      const audio = this.sounds[key];
      if (audio) {
        audio.pause();
        try {
          audio.currentTime = 0;
        } catch (e) {}
      }
      delete this.sounds[key];
      delete this.pendingControl[key];
    });
  }
}

class EventEmitter {
  constructor(mixin) {
    this.event = Object.create(null);
    this.mixin = mixin;
  }

  // 监听
  on(type, listener) {
    (this.event[type] || (this.event[type] = [])).push(listener);
    return listener;
  }

  // 一次性监听：触发前先摘掉自己，重入 emit 也不会重复调用
  once(type, listener) {
    const wrapper = (...args) => {
      this.off(type, wrapper);
      return listener.apply(this, args);
    };
    wrapper.$origin = listener;
    return this.on(type, wrapper);
  }

  // 发送监听
  // 第三个参数 next 供需要延续事件链的场景使用（例如战斗结束后移除地图块）。
  // 单个监听器抛错不应中断「其他监听器」的执行，但整条事件链必须视为失败：
  // EventBlock 依赖 emit(...)===false 决定是否停下主角。原实现取「最后一个非
  // undefined 返回值」，前一个监听器的 false 会被后一个的 true 覆盖，异常也被
  // 吞成 undefined，结果就是踩上怪格却没进战斗、后续 removeBlock 照常执行。
  emit(type, data, next) {
    const listeners = this.event[type] || (this.event[type] = []);
    let result;
    let aborted = false;
    // 复制一份：监听器可能在回调里 off/once，避免遍历中下标漂移
    listeners.slice().forEach(fn => {
      let value;
      try {
        value = fn.call(this, data, this.mixin, next);
      } catch (error) {
        console.error(`[EventEmitter] ${type} 监听异常`, error);
        aborted = true;
        return;
      }
      if (value === false) {
        aborted = true;
      }
      if (value !== undefined) {
        result = value;
      }
    });
    return aborted ? false : result;
  }

  // 移除监听器
  off(type, listener) {
    const listeners = this.event[type];
    if (!listeners || !listener) {
      return;
    }
    // 支持用 once 的原始函数反查包装函数；找不到时不能 splice(-1) 误删最后一个
    const index = listeners.findIndex(fn => fn === listener || fn.$origin === listener);
    if (index >= 0) {
      listeners.splice(index, 1);
    }
  }
  registry(...events) {
    events.forEach(event => {
      Object.entries(event).forEach(([key, value]) => {
        this.on(key, value);
      });
    });
  }
}

function createNode(createtor, props, ...children) {
  const $parent = this; // 创建的组件
  // class component
  // view node
  return {
    createtor,
    props,
    children,
    get $parent() {
      return $parent;
    }
  };
}

// 供组件内部驱动简单循环动画，例如怪物抽帧。
// interval 沿用旧单位：以 60fps 为基准的帧数（8 ≈ 133ms）；
// 小于 1 表示每次调用都推进，保持战斗箭头等原有视觉不变。
// 内部按真实时间推进，高刷屏不再让动画成倍加速。
function createLoop(start = 0, end = 1, step = 1, interval = 1, repeat = true) {
  const everyCall = interval < 1;
  const intervalMs = everyCall ? 0 : Math.max(1, interval * (1000 / 60));
  let value = start;
  let acc = 0;
  let last = 0;
  return () => {
    const now = performance.now();
    if (!last) last = now;
    const delta = Math.min(now - last, 250); // 后台切回时不要一次追太多帧
    last = now;
    if (!everyCall) {
      acc += delta;
      if (acc < intervalMs) return value;
      acc %= intervalMs;
    }
    value += step;
    if (value > end) {
      value = repeat ? start : end;
    }
    return value;
  };
}
function createInstance(next) {
  const $instance = Object.create(null);
  const $parent = next.$parent;
  const entries = Object.entries(next.createtor);
  entries.forEach(([key, value]) => {
    if (value.bind) {
      $instance[key] = value.bind($instance);
    }
  });
  $instance.$createElement = createNode;
  $instance.createLoop = createLoop;
  $instance.$config = $parent.$config;
  $instance.$state = $parent.$state;
  $instance.$loader = $parent.$loader;
  $instance.$event = $parent.$event;
  $instance.$sound = $parent.$sound;
  $instance.$render = $parent.$render;
  $instance.props = next.props;
  $instance.children = next.children;
  $instance.onCreate?.();

  // createNode上面生成实例
  next.$instance = $instance;
  next.$node = null;
  renderNode(next);
}
function destroyInstance(pre) {
  // && isBoolean(pre)
  if (!isDisalbedElement(pre)) {
    if (isComponent(pre)) {
      // 组件
      destroyInstance(pre.$node);
      pre.$instance.onDestroy?.();
    } else if (isArray(pre)) {
      pre.forEach(item => {
        destroyInstance(item);
      });
    } else if (isElement(pre)) {
      // view
      destroyInstance(pre.children);
    }
  }
}

// next
// { createtor, children, }
// createNode上面更新实例

function updateInstance(pre, next) {
  const $instance = pre.$instance;
  next.$instance = $instance;
  next.$node = pre.$node;
  const prevProps = $instance.props;
  $instance.props = next.props;
  // Modal 等容器组件会直接渲染 this.children；不更新就会永远持有
  // 首次创建时的子 vnode（例如 shopId 还是 undefined 的旧 Shop）。
  $instance.children = next.children;
  // 给组件一个响应 props 变化的时机，避免只能在 render() 里轮询副作用
  $instance.onUpdate?.(next.props, prevProps);
  renderNode(next);
}
function renderNode(next) {
  const $node = next.$instance.render?.();
  next.$node = patchNode(next.$node, $node);
}
function patchNode(preNode, nextNode) {
  // 缓存命中短路：组件 render 返回与上一帧完全相同的 vnode 对象时
  // （EventBlock 的 $renderCache），子树没有任何变化，逐层 identity diff
  // 是纯浪费——这是每帧 patch 开销的最大来源。数组不短路：数组内的组件
  // 需要每帧跑 render（抽帧/状态检查），且当前没有组件缓存数组。
  if (preNode === nextNode && !isArray(nextNode)) {
    return nextNode;
  }
  // undefined null
  // string number
  // array
  // class component
  // view node
  if (isDisalbedElement(nextNode)) {
    destroyInstance(preNode);
  } else if (isElement(nextNode)) {
    if (isElement(preNode)) {
      patchNode(preNode?.children, nextNode.children);
    } else {
      destroyInstance(preNode);
      patchNode(null, nextNode.children);
    }
  } else if (isComponent(nextNode)) {
    if (preNode && preNode.createtor === nextNode.createtor && preNode.props?.key === nextNode.props?.key) {
      updateInstance(preNode, nextNode);
    } else {
      destroyInstance(preNode);
      createInstance(nextNode);
    }
  } else if (isArray(nextNode)) {
    nextNode.nodeMap = new Map();
    const preMap = isArray(preNode) ? preNode.nodeMap || new Map(preNode.map((child, i) => [child?.props?.key ?? i, child])) : null;
    if (!preMap) {
      destroyInstance(preNode);
    }
    for (let i = 0; i < nextNode.length; i++) {
      const nextChildNode = nextNode[i];
      // 用 ?? 而非 ||：key=0 是合法 key，|| 会把它误当成无 key 回退到下标，
      // 位置一变就无法匹配、组件被错误销毁重建（内部 loop / 状态丢失）。
      const key = nextChildNode?.props?.key ?? i;
      nextNode.nodeMap.set(key, nextChildNode);
      patchNode(preMap && preMap.get(key), nextChildNode);
    }
    // 新数组里已消失的 key 必须销毁，否则 onDestroy 不触发，
    // blockRegistry 一类注册表会残留上一批节点。
    if (preMap) {
      preMap.forEach((oldChild, key) => {
        if (!nextNode.nodeMap.has(key)) {
          destroyInstance(oldChild);
        }
      });
    }
  }
  return nextNode;
}

// 连续出错超过这个数就停帧：一帧的偶发异常可以跳过，但状态损坏时
// 继续 60fps 空转只会刷日志、掩盖故障。
const MAX_CONSECUTIVE_FRAME_ERRORS = 30;
class Engine {
  constructor($app) {
    this.$app = $app;
    if (this.checkRunTime()) {
      this.$loader = new Loader();
      this.$loader.loadConfig().catch(error => {
        alert("config.json不存在" + error);
        return null;
      }).then(config => config && this.init(config));
    } else {
      alert("不能直接运行index.html 或者 Chrome版本太老");
    }
  }
  checkRunTime() {
    // 只拒绝 file: 协议（fetch 静态资源会失败），其余按实际能力判断。
    // 旧实现依赖 navigator.userAgentData，导致 Firefox / Safari 被误判为老浏览器。
    if (location.protocol === "file:") {
      return false;
    }
    return typeof fetch === "function" && typeof Promise === "function" && typeof requestAnimationFrame === "function" && !!document.createElement("canvas").getContext("2d");
  }
  init(config) {
    document.title = config.title;
    this.$config = config; // 游戏配置，不允许更改

    this.$state = {
      save: Object.create(null)
    }; // 游戏存档，可以修改

    this.$sound = new Sound(config); // 音频控制器
    this.$loader.attachSound(this.$sound); // 首屏进度条纳入声音批量预加载
    this.$render = new Render(config, this.$loader); // 渲染器 + 事件控制器

    this.$eventStream = new EventStream(this);
    this.$event = new EventEmitter({
      $config: this.$config,
      $state: this.$state,
      $loader: this.$loader,
      $sound: this.$sound,
      $render: this.$render
    });
    // 自引用：事件处理器常需要转发另一个事件（例如「开面板顺带关商店」）。
    // 构造 EventEmitter 时 this.$event 还不存在，只能建好后再补进 mixin。
    this.$event.mixin.$event = this.$event;
    this.$root = null;

    // 先把主字体加载就绪，再启动其余资源批次与首帧渲染：
    // 避免 Loading 页的标题/文案先用系统回退字体绘制，字形字重不一致。
    this.$loader.ensureFontLoaded(config).then(() => {
      this.$loader.init(config); // 资源加载器
      this.gameStart();
    });
  }
  gameStop() {
    this.$running = false;
    if (this.$requestAnimationId) {
      cancelAnimationFrame(this.$requestAnimationId);
      this.$requestAnimationId = null;
    }
    // 停帧时一并解绑输入，避免 restart 后同一次点击被两套监听重复处理。
    this.$eventStream?.destroy?.();
  }
  gameStart() {
    // 重复调用不应产生第二条 rAF 循环：否则 gameStop 只能取消最后一条，
    // 旧循环会继续在后台跑并反复重建整棵树。
    if (this.$running) {
      return;
    }
    this.$eventStream?.bindEvents?.();
    this.$running = true;
    const next = () => {
      if (!this.$running) {
        return;
      }
      this.$requestAnimationId = requestAnimationFrame(() => {
        if (!this.$running) {
          return;
        }
        // 一帧里任何环节抛错（事件处理器 / 组件 render / 绘制）都不能让
        // rAF 循环断掉：next() 不执行则游戏永久停帧，而 $running 仍为 true
        // 又让 gameStart() 的重入保护拒绝重启，只能刷新页面。
        try {
          // 页面切到后台时不渲染：rAF 自身会降频，但整棵树每帧重建 + 重绘
          // 仍是纯浪费。游戏内计时都用绝对时间戳，跳过帧不会让剧情/限时走样，
          // 回到前台第一帧立刻补上。
          if (typeof document === "undefined" || !document.hidden) {
            this.gameKeyFrame();
          }
          // 正常帧清零；同一错误只在首次出现时打印，恢复后再次出错还能再报。
          this.$frameErrors = 0;
          this.$lastFrameError = null;
        } catch (error) {
          this.reportFrameError?.(error);
        } finally {
          next();
        }
      });
    };
    next();
  }

  // 帧异常节流上报：同一个错误反复出现时只打印一次；但连续出错达到阈值
  // 就停帧并给出可见提示，避免坏状态下 60fps 空转、玩家只看到卡死的画面。
  reportFrameError(error) {
    this.$frameErrors = (this.$frameErrors || 0) + 1;
    const message = error && error.message || String(error);
    if (message !== this.$lastFrameError) {
      this.$lastFrameError = message;
      console.error("[Engine] 帧更新异常，循环已跳过该帧", error);
    }
    if (this.$frameErrors >= MAX_CONSECUTIVE_FRAME_ERRORS) {
      this.gameStop();
      console.error(`[Engine] 连续 ${MAX_CONSECUTIVE_FRAME_ERRORS} 帧异常，已停止游戏循环`, error);
      this.showFatalError(message);
    }
  }
  showFatalError(message) {
    let box = document.getElementById("engine-fatal");
    if (!box) {
      box = document.createElement("div");
      box.id = "engine-fatal";
      Object.assign(box.style, {
        position: "fixed",
        left: "50%",
        top: "50%",
        transform: "translate(-50%, -50%)",
        zIndex: "99999",
        maxWidth: "80vw",
        padding: "16px 20px",
        background: "#1b1b1b",
        color: "#fff",
        border: "1px solid #f66",
        borderRadius: "8px",
        font: "14px/1.6 sans-serif",
        textAlign: "center"
      });
      const text = document.createElement("div");
      box.appendChild(text);
      const button = document.createElement("button");
      button.textContent = "刷新重试";
      button.style.marginTop = "12px";
      button.addEventListener("click", () => location.reload());
      box.appendChild(button);
      document.body.appendChild(box);
    }
    box.firstChild.textContent = `引擎已停止：连续 ${MAX_CONSECUTIVE_FRAME_ERRORS} 帧异常。${message || ""}`;
  }
  gameKeyFrame() {
    // 录像按帧号记录/回放，帧计数必须单调递增且不随停帧重置。
    this.$frame = (this.$frame || 0) + 1;
    this.$eventStream?.tick?.();
    this.$eventStream.calc(this.$root);
    const newRoot = createNode.call(this, this.$app, null);
    this.$root = patchNode(this.$root, newRoot);
    this.$render.render(this.$root); // 渲染开始
  }
}

export { Engine as default };
//# sourceMappingURL=Engine.js.map
