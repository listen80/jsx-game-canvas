function checkFont(name, size = 16) {
  return document.fonts.check(`${size}px ${name}`);
}
const fontsIos = ['娃娃体-简', '兰亭黑-简', '凌慧体-简', '翩翩体-简', '魏碑体-简', '雅痞体-简', '苹方-简', '楷体-简', '黑体-简', '宋体-简'];
const fontsAndroid = ['Roboto', 'Noto Sans', 'Droid'];
const fontsMircroSoft = ['楷体', '黑体', '宋体', '微软雅黑', '仿宋'];
const fonts = [...fontsMircroSoft, ...fontsIos, ...fontsAndroid];
const fontFamily = fonts.find(checkFont) || '楷体';

const baseStyle = {
  direction: 'ltr',
  fillStyle: '#fff',
  // filter: 'grayscale(.9)',
  filter: 'none',
  font: '16px ' + fontFamily,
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
      context.drawImage(imgElement, sx * pixelRatio, sy * pixelRatio, swidth * pixelRatio, sheight * pixelRatio, offsetX * pixelRatio, offsetY * pixelRatio, width * pixelRatio, height * pixelRatio);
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
      context.fillRect(offsetX * pixelRatio, offsetY * pixelRatio, Math.max(0, (screenWidth - offsetX) * pixelRatio), 32);
    }
  }
}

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

class Render extends Draw {
  constructor(config, $loader) {
    super();
    this.config = config.screen;
    this.$loader = $loader;
    this.initCanvas();
  }
  getImage(src) {
    const image = this.$loader.getResource("image")[src];
    return image;
  }
  initCanvas() {
    const {
      pixelRatio,
      el,
      width = 13,
      height = 13
    } = this.config;
    const canvas = document.createElement("canvas");
    this.canvas = canvas;
    this.context = canvas.getContext("2d");
    this.canvas.width = width * pixelRatio;
    this.canvas.height = height * pixelRatio;
    const dom = document.querySelector(el || "#game") || document.body;
    dom && dom.appendChild(this.canvas);
    this.mergeStyle(baseStyle);
    this.getCanvasRenderRect();
  }
  getCanvasRenderRect() {
    const canvas = this.canvas;
    this.canvas.$offsetWidth = canvas.offsetWidth;
    this.canvas.$offsetHeight = canvas.offsetHeight;
  }
  mergeStyle(style) {
    Object.assign(this.context, style);
  }
  drawNode(node, offsetX, offsetY, offsetParent) {
    const {
      context
    } = this;
    context.save();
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
      if (text != null) {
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
    context.restore();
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
  render(createdNode) {
    this.clearRect();
    this.renderAnything(createdNode, 0, 0, null);
  }
}

const formatText = text => {
  const o = Object.create(null);
  const dataArray = text.split(/\r?\n/);
  const keys = dataArray.shift().split(',');
  dataArray.forEach((row, index) => {
    if (!row.trim() || row.startsWith('//') || row.startsWith('#')) {
      return;
    }
    const properties = row.split(',');
    const [id] = properties;
    const item = {
      sy: index
    };
    keys.forEach((key, index) => {
      const value = properties[index];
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
  return fetch(url).then(data => data.json());
}
function loadText(url) {
  return fetch(url).then(data => data.text()).then(data => formatText(data));
}

class Loader {
  #resource = Object.create(null);
  #pendingImages = Object.create(null);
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
  }
  init(config) {
    this.config = config;
    const gen = this.beginLoad();
    this.loadMapping(gen);
    this.loadImage(gen);
    this.loadSprite(gen);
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
    if (this.loaded === this.total) {
      this.loading = false;
    }
  }
  fail(gen, label, error) {
    if (gen !== undefined && this.isCurrent(gen)) {
      this.loading = false;
    }
    console.error(`[Loader] ${label} 加载失败`, error);
  }

  // 单张图片按需加载并去重；绘制时缺图兜底也走这里，
  // 不能调用无参的 loadImage()（那会重新加载配置里的所有图片）。
  loadImageByName(name, gen, base = "Image", key = name) {
    const cacheKey = `${base}/${key}`;
    if (this.#resource.image[key]) {
      return Promise.resolve(this.#resource.image[key]);
    }
    if (!this.#pendingImages[cacheKey]) {
      this.#pendingImages[cacheKey] = loadImage(`${base}/${name}`).then(img => {
        this.#resource.image[key] = img;
        delete this.#pendingImages[cacheKey];
        return img;
      }).catch(error => {
        delete this.#pendingImages[cacheKey];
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
      loadText(`Data/${name}`).then(data => {
        if (!this.isCurrent(gen)) {
          return;
        }
        this.#resource.mapping = data;
        this.loaded++;
        this.checkStatus();
      }).catch(error => this.fail(gen, `Data/${name}`, error));
    });
  }
  loadImage(gen) {
    this.config.resource.images.forEach(name => {
      this.total++;
      this.loadImageByName(name, gen).then(() => {
        if (!this.isCurrent(gen)) {
          return;
        }
        this.loaded++;
        this.checkStatus();
      }).catch(() => {
        // 图片失败不能吞掉：否则 loaded 永远追不上 total，loading 卡死在加载页。
        // loadImageByName 内部已打印具体错误，这里只推进进度让首屏能继续。
        if (this.isCurrent(gen)) {
          this.loaded++;
          this.checkStatus();
        }
      });
    });
  }
  loadSprite(gen) {
    this.config.resource.sprites.forEach(name => {
      this.total++;
      // 图集 PNG 在 Sprite/ 目录，资源键仍用 type（如 enemys）供 EventBlock 取图
      this.loadImageByName(`${name}.png`, gen, "Sprite", name).then(() => {
        if (!this.isCurrent(gen)) {
          return;
        }
        this.loaded++;
        this.checkStatus();
      }).catch(() => {
        // 同 loadImage：图集 PNG 失败也要推进进度，避免永久卡在 Loading
        if (this.isCurrent(gen)) {
          this.loaded++;
          this.checkStatus();
        }
      });
      this.total++;
      loadText(`Sprite/${name}.dat`).then(data => {
        if (!this.isCurrent(gen)) {
          return;
        }
        this.#resource.sprites[name] = data;
        this.loaded++;
        this.checkStatus();
      }).catch(error => this.fail(gen, `Sprite/${name}.dat`, error));
    });
  }
  loadMap(id) {
    const gen = this.beginLoad();
    const request = this.startRequest("maps", id);
    this.total++;
    return loadJSON(`Maps/${id}.json`).then(data => {
      if (this.isLatest(request)) {
        this.#resource.maps[id] = data;
      }
      if (this.isCurrent(gen)) {
        this.loaded++;
        this.checkStatus();
      }
      return data;
    }).catch(error => {
      this.fail(gen, `Maps/${id}.json`, error);
      throw error;
    });
  }

  // 商店不存在 Loading 场景，不重置进度也不置 loading，
  // 只做按 key 的请求代次控制。
  loadShop(id) {
    const request = this.startRequest("shops", id);
    return loadJSON(`Shops/${id}.json`).then(data => {
      if (this.isLatest(request)) {
        this.#resource.shops[id] = data;
      }
      return data;
    }).catch(error => {
      this.fail(undefined, `Shops/${id}.json`, error);
      throw error;
    });
  }

  // 只取地图元信息（如中文楼层名），不触发进度条/Loading 场景。
  // 楼层列表需要显示 27 层的名字，走 loadMap 会闪 Loading 并切地图。
  loadMapMeta(id) {
    const request = this.startRequest("maps", id);
    return loadJSON(`Maps/${id}.json`).then(data => {
      if (this.isLatest(request)) {
        this.#resource.maps[id] = data;
      }
      return data;
    }).catch(error => {
      this.fail(undefined, `Maps/${id}.json`, error);
      throw error;
    });
  }
  loadJSON(id) {
    const request = this.startRequest("maps", id);
    return loadJSON(`Data/${id}.json`).then(data => {
      if (this.isLatest(request)) {
        this.#resource.maps[id] = data;
      }
      return data;
    }).catch(error => {
      this.fail(undefined, `Data/${id}.json`, error);
      throw error;
    });
  }
  loadConfig() {
    return loadJSON("config.json");
  }
}

class Sound {
  constructor(config) {
    this.config = config;
    this.sounds = Object.create(null);
    this.enabled = {
      bgm: true,
      se: true
    };
    this.total = Infinity;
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
        }
      });
    }
  }
  control(type, name, control) {
    if (!name) {
      return null;
    }
    const key = `${type}/${name}`;
    let audio = this.sounds[key];
    if (audio) {
      // 复用已缓存的音频，否则每次播放都 new Audio，旧对象无法统一停掉
      audio.loop = type === 'bgm';
      if (control === 'play') {
        try {
          audio.currentTime = 0;
        } catch (e) {}
      }
      const p = audio[control]();
      p && p.catch && p.catch(() => {});
      return audio;
    }
    audio = loadSound(`Sound/${type}/${name}`, (src, el) => {
      // stopAll 会删掉缓存；已被清理的加载回调不能再 start 播放，
      // 否则换层后上一层 BGM 会在 canplay 时复活。
      if (!el || this.sounds[key] !== audio) {
        return;
      }
      el.loop = type === 'bgm';
      const p = el[control]();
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
  pause(type, name) {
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
    });
  }
}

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
[...listEvents, ...keyEvents].forEach(name => {
  map[name.toLocaleLowerCase()] = `on${name}`;
});
class EventStream {
  constructor(engine) {
    this.$render = engine.$render;
    this.canvas = this.$render.canvas;
    this.$engine = engine;
    this.pixelRatio = engine.$config.screen && engine.$config.screen.pixelRatio || 32;
    this.currentFramesList = [];
    this.touchStart = null;
    this.lastSyntheticClickAt = 0;
    this.lastSyntheticClickPoint = null;
    this.bindEvents();
    const canvas = this.canvas;
    this.canvas.$offsetWidth = canvas.offsetWidth;
    this.canvas.$offsetHeight = canvas.offsetHeight;
  }
  callback = e => {
    const canvas = this.canvas;
    const {
      pixelRatio = 32
    } = this.$engine.$config.screen || {};
    const width = canvas.width;
    const height = canvas.height;

    // 触摸事件没有 offsetX/offsetY，统一从 touches / clientX 取指针坐标
    const touch = e.changedTouches && e.changedTouches[0] || e.touches && e.touches[0];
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
      this.touchStart = {
        x: clientX,
        y: clientY,
        at: Date.now()
      };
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
      const moved = Math.abs(clientX - start.x) > TAP_MOVE_TOLERANCE || Math.abs(clientY - start.y) > TAP_MOVE_TOLERANCE;
      const held = Date.now() - start.at > TAP_MAX_DURATION;
      if (moved || held) {
        return; // 滑动/长按不触发点击
      }
      // 合成一次 click：复用同一套坐标与命中判定。
      // 原生 TouchEvent 的属性挂在原型上，展开运算符拿不到，
      // 因此显式构造一个只含引擎所需字段的普通对象。
      this.lastSyntheticClickAt = Date.now();
      this.lastSyntheticClickPoint = {
        x: canvasX,
        y: canvasY
      };
      this.collectEvent({
        type: "click",
        name: map.click,
        canvasX,
        canvasY,
        gameX: e.gameX,
        gameY: e.gameY,
        // 触摸事件没有 code 字段，命中判定按像素矩形走，与鼠标一致
        code: undefined,
        cancelBubble: false
      });
      return;
    }

    // 浏览器在 touchend 之后通常还会补发一次合成 click（preventDefault
    // 拦不住所有浏览器），同一次点按触发两遍会让「开门扣两把钥匙」这类
    // 操作出错。这里只在「时间接近且位置重合」时才判定为同一击，
    // 避免误伤触屏笔记本上紧接的真实鼠标点击。
    if (e.type === "click" && this.lastSyntheticClickPoint) {
      const point = this.lastSyntheticClickPoint;
      const near = Math.abs(canvasX - point.x) <= SYNTHETIC_CLICK_GUARD_PX && Math.abs(canvasY - point.y) <= SYNTHETIC_CLICK_GUARD_PX;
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
  bind(events, dom) {
    events.forEach(name => {
      dom.addEventListener(name.toLowerCase(), this.callback, {
        passive: false
      });
    });
  }
  bindEvents() {
    const canvas = this.canvas;
    this.bind(listEvents, canvas);
    this.bind(keyEvents, window);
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
    const ratio = this.pixelRatio;
    const left = rect.x * ratio;
    const top = rect.y * ratio;
    const right = left + rect.width * ratio;
    const bottom = top + rect.height * ratio;
    this.currentFramesList.forEach(e => {
      if (e.code) {
        e.$node = node;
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
    this.calcAnything(node, 0, 0, null);
    this.runEvents();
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
  // 单个监听器抛错不应中断整条链，但错误要显式报出来便于定位。
  emit(type, data, next) {
    const listeners = this.event[type] || (this.event[type] = []);
    let result;
    // 复制一份：监听器可能在回调里 off/once，避免遍历中下标漂移
    listeners.slice().forEach(fn => {
      let value;
      try {
        value = fn.call(this, data, this.mixin, next);
      } catch (error) {
        console.error(`[EventEmitter] ${type} 监听异常`, error);
        return;
      }
      if (value !== undefined) {
        result = value;
      }
    });
    return result;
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

    this.$loader.init(config); // 资源加载器

    this.$sound = new Sound(config); // 音频控制器

    this.$render = new Render(config, this.$loader); // 渲染器 + 事件控制器

    this.$eventStream = new EventStream(this);
    this.$event = new EventEmitter({
      $config: this.$config,
      $state: this.$state,
      $loader: this.$loader,
      $sound: this.$sound,
      $render: this.$render
    });
    this.$root = null;
    this.gameStart();
  }
  gameStop() {
    this.$running = false;
    if (this.$requestAnimationId) {
      cancelAnimationFrame(this.$requestAnimationId);
      this.$requestAnimationId = null;
    }
  }
  gameStart() {
    // 重复调用不应产生第二条 rAF 循环：否则 gameStop 只能取消最后一条，
    // 旧循环会继续在后台跑并反复重建整棵树。
    if (this.$running) {
      return;
    }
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
          this.gameKeyFrame();
        } catch (error) {
          this.reportFrameError?.(error);
        } finally {
          next();
        }
      });
    };
    next();
  }

  // 帧异常节流上报：同一个错误反复出现时只打印一次，既不刷屏也不会
  // 让整条 rAF 循环静默死掉；开发环境可在控制台看到首个完整堆栈。
  reportFrameError(error) {
    const message = error && error.message || String(error);
    if (message !== this.$lastFrameError) {
      this.$lastFrameError = message;
      console.error("[Engine] 帧更新异常，循环已跳过该帧", error);
    }
  }
  gameKeyFrame() {
    this.$eventStream.calc(this.$root);
    const newRoot = createNode.call(this, this.$app, null);
    this.$root = patchNode(this.$root, newRoot);
    this.$render.render(this.$root); // 渲染开始
  }
}

export { Engine as default };
//# sourceMappingURL=Engine.js.map
