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
  fillStyle: 'black',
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

// const { textAlign, textBaseline } = context;
// const x = { start: 0, left: 0, center: 0.5, right: 1, end: 0 };
// const y = {
//   alphabetic: 0,
//   hanging: 0,
//   ideographic: 0,
//   top: 0,
//   middle: 0.5,
//   bottom: 1,
// };
// start 默认。文本在指定的位置开始。
// end 文本在指定的位置结束。
// center 文本的中心被放置在指定的位置。
// left 文本在指定的位置开始。
// right 文本在指定的位置结束。

// alphabetic 默认。文本基线是普通的字母基线。
// top 文本基线是 em 方框的顶端。
// hanging 文本基线是悬挂基线。
// middle 文本基线是 em 方框的正中。
// ideographic 文本基线是表意基线。
// bottom 文本基线是 em 方框的底端。
// context.fillText(
//   text,
//   (offsetX + width * x[textAlign]) * size,
//   (offsetY + height * y[textBaseline]) * size
// );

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
      context.beginPath();
      context.rect(offsetX * pixelRatio, offsetY * pixelRatio, width * pixelRatio, height * pixelRatio);
      const image = this.getImage(bgImage);
      if (image) {
        context.fillStyle = context.createPattern(image, "repeat");
        context.fill();
        context.closePath();
        context.restore();
      } else {
        this.$loader.loadImage(bgImage);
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
  drawText(node, offsetX, offsetY) {
    const {
      text,
      size
    } = node.props;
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
  drawTextPrimitiv(text, offsetX, offsetY, node) {
    const {
      size
    } = node.props;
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
      context.fillStyle = lineGradient;
      context.fillRect(offsetX * pixelRatio, offsetY * pixelRatio, 2000, 32);
    }
  }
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
    this.initCanvas(config);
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
    // 非class component
    // view node
    // { props, children }
    if (node.props) {
      const {
        position,
        size
      } = node.props;
      const {
        x = 0,
        y = 0
      } = position || {};
      const {
        width = 0,
        height = 0
      } = size || {};
      const {
        align = "left",
        verticalAlign = "top"
      } = node.props;
      const offsetAlign = {
        left: 0,
        center: -0.5,
        right: -1
      };
      const offsetAlignRate = offsetAlign[align];
      offsetX += x + width * offsetAlignRate;
      const offsetVerticalAlign = {
        top: 0,
        middle: -0.5,
        bottom: -1
      };
      const offsetVerticalAlignRate = offsetVerticalAlign[verticalAlign];
      offsetY += y + height * offsetVerticalAlignRate;
    }
    this.drawNode(node, offsetX, offsetY, offsetParent);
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
const loadMovie = (src, callback) => {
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

const emptyImage = new Image();
class Loader {
  #resource = Object.create(null);
  constructor() {
    this.loaded = 0;
    this.total = 0;
    this.loading = true;
    this.#resource = Object.create(null);
    this.#resource.maps = Object.create(null);
    this.#resource.shops = Object.create(null);
    this.#resource.image = Object.create(null);
    this.#resource.sprites = Object.create(null);
  }
  init(config) {
    // this.loading = true
    // config.init.map((item) => this.loadJSON(item))

    // .then(
    //   (...all) => {
    //     config.init.forEach((item, index) => {
    //       config[item] = all[index];
    //     });
    //   }
    // )
    this.config = config;
    this.loadMapping();
    this.loadImage();
    this.loadSprite();
  }
  getLoaded() {
    return this.loaded;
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
  loadMapping() {
    this.config.resource.mapping.forEach(name => {
      this.total++;
      loadText(`Data/${name}`).then(data => {
        this.loaded++;
        this.#resource.mapping = data;
      });
    });
  }
  loadImage() {
    this.config.resource.images.forEach(name => {
      this.total++;
      loadImage(`Image/${name}`).then(data => {
        this.#resource.image[name] = data;
        this.loaded++;
        this.checkStatus();
      });
    });
  }
  loadMovie() {
    this.config.resource.images.forEach(name => {
      this.total++;
      loadMovie(`Image/${name}`).then(data => {
        this.#resource.image[name] = data;
        this.loaded++;
        this.checkStatus();
      });
    });
  }
  loadSprite() {
    this.config.resource.sprites.forEach(name => {
      this.total++;
      loadImage(`Sprite/${name}.png`).then(data => {
        this.#resource.image[name] = data;
        this.loaded++;
        this.checkStatus();
      });
      this.total++;
      loadText(`Sprite/${name}.dat`).then(data => {
        this.#resource.sprites[name] = data;
        this.loaded++;
        this.checkStatus();
      });
    });
  }
  loadMap(id) {
    // if (this.#resource.maps[id]) {
    //   return Promise.resolve(this.#resource.maps[id]);
    // }
    this.loaded = 0;
    this.total = 0;
    this.total++;
    return loadJSON(`Maps/${id}.json`).then(data => {
      this.#resource.maps[id] = data;
      this.loaded++;
      this.checkStatus();
      return data;
    });
  }
  loadShop(id) {
    // if (this.#resource.maps[id]) {
    //   return Promise.resolve(this.#resource.maps[id]);
    // }
    this.loaded = 0;
    this.total = 0;
    this.total++;
    return loadJSON(`Shops/${id}.json`).then(data => {
      this.#resource.shops[id] = data;
      this.loaded++;
      this.checkStatus();
      return data;
    });
  }
  loadJSON(id) {
    this.loaded = 0;
    this.total = 0;
    this.total++;
    return loadJSON(`Data/${id}.json`).then(data => {
      this.#resource.maps[id] = data;
      this.loaded++;
      this.checkStatus();
      return data;
    });
  }
  loadConfig() {
    return loadJSON("config.json");
  }
  loadImageNext(url) {
    this.#resource.image[url] = emptyImage;
    this.total++;
    if (!url) {
      return;
    }
    return loadImage(`Image/${url}`).then(data => {
      this.#resource.image[url] = data;
      this.loaded++;
      this.checkStatus();
    }).catch(e => {});
  }
}

class Sound {
  constructor(config) {
    this.config = config;
    this.sounds = Object.create(null);
    this.total = Infinity;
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
      p && p.catch && p.catch(e => e && console.log(e));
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
      p && p.catch && p.catch(e => e && console.log(e));
    });
    this.sounds[key] = audio;
    return audio;
  }
  play(type, name) {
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

const mouseEvents = ["Click"
// "ContextMenu",
// "Wheel",
// "MouseDown",
// "MouseUp",
// "MouseMove",
];
const figureEvents = ["TouchStart", "TouchEnd", "TouchMove", "TouchCancel"];
const keyEvents = ["KeyDown", "KeyUp"];
const listEvents = [...mouseEvents, ...figureEvents];
const map = Object.create(null);
[...listEvents, ...keyEvents].forEach(name => {
  map[name.toLocaleLowerCase()] = `on${name}`;
});
class EventStream {
  constructor(engine) {
    this.$render = engine.$render;
    this.canvas = this.$render.canvas;
    this.$engine = engine;
    this.currentFramesList = [];
    this.bindEvents();
    const canvas = this.canvas;
    this.canvas.$offsetWidth = canvas.offsetWidth;
    this.canvas.$offsetHeight = canvas.offsetHeight;
  }
  callback = e => {
    const canvas = this.canvas;
    const {
      pixelRatio = 32
    } = this.$engine.$config;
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
    e.name = map[e.type];
    // 仅 touchmove 阻止页面滚动；touchstart/end 放行以保留浏览器合成的 click
    if (e.type === "touchmove") {
      e.preventDefault();
    }
    this.colletEvent(e);
  };
  colletEvent(e) {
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
    props?.[name]?.(e, props);
    !e.cancelBubble && this.runEvent(offsetParent, name, e);
  }
  runEvents() {
    this.currentFramesList.forEach(e => {
      const {
        name,
        $node
      } = e;
      this.runEvent($node, name, e);
    });
    // const length = this.currentFramesList.length;
    // this.currentFramesList.splice(0, length);
    this.currentFramesList = [];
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
  unbindEvents() {
    this.canvas;
    listEvents.forEach(name => {
      document.addEventListener(name.toLowerCase(), this.callback, {
        passive: false
      });
    });
  }
  calcChildren(node, offsetX, offsetY, offsetParent) {
    const {
      children
    } = node;
    children.forEach(child => this.calcAnything(child, offsetX, offsetY, node));
  }
  calcNode(node, offsetX, offsetY, offsetParent) {
    // 非class component
    // view node
    // { props, children }
    const {
      props
    } = node;
    if (props) {
      const {
        position,
        size
      } = props;
      const {
        x = 0,
        y = 0
      } = position || {};
      const {
        width = 0,
        height = 0
      } = size || {};
      const {
        align,
        verticalAlign
      } = props;
      if (align) {
        const offsetAlign = {
          left: 0,
          center: -0.5,
          right: -1
        };
        const offsetAlignRate = offsetAlign[align];
        offsetX += x + width * offsetAlignRate;
      } else {
        offsetX += x;
      }
      if (verticalAlign) {
        const offsetVerticalAlign = {
          top: 0,
          middle: -0.5,
          bottom: -1
        };
        const offsetVerticalAlignRate = offsetVerticalAlign[verticalAlign];
        offsetY += y + height * offsetVerticalAlignRate;
      } else {
        offsetY += y;
      }
    }
    node.offsetParent = offsetParent;
    this.calcEvent(node, offsetX, offsetY, offsetParent);
    this.calcChildren(node, offsetX, offsetY, offsetParent);
  }
  calcEvent(node, offsetX, offsetY) {
    // events of mouse
    const {
      props
    } = node;
    if (props) {
      const {
        size
      } = props;
      const {
        width = 0,
        height = 0
      } = size || {};
      this.currentFramesList.forEach(e => {
        if (e.code) {
          e.$node = node;
          return;
        }
        const {
          gameX,
          gameY
        } = e;
        if (gameX >= offsetX && gameX < width + offsetX && gameY >= offsetY && gameY < height + offsetY) {
          e.$node = node;
        }
      });
    }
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
    this.event = {};
    this.mixin = mixin;
  }

  // 监听
  on(type, listener) {
    this.event[type] = this.event[type] || [];
    this.event[type].push(listener);
  }

  // 发送监听
  // 第三个参数 next 供需要延续事件链的场景使用（例如战斗结束后移除地图块）
  emit(type, data, next) {
    this.event[type] = this.event[type] || [];
    let result;
    this.event[type].forEach(fn => {
      const value = fn.call(this, data, this.mixin, next);
      if (value !== undefined) {
        result = value;
      }
    });
    return result;
  }

  // 移除监听器
  off(type, listener) {
    this.event[type] = this.event[type] || [];
    const index = this.event[type].indexOf(listener);
    this.event[type].splice(index, 1);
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

// 供组件内部驱动简单循环动画，例如战斗画面里的箭头
function createLoop(start = 0, end = 1, step = 1, interval = 1, repeat = true) {
  let value = start;
  let tick = 0;
  return () => {
    tick++;
    if (tick >= interval) {
      tick = 0;
      value += step;
      if (value > end) {
        value = repeat ? start : end;
      }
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
function destoryInstance(pre) {
  // && isBoolean(pre)
  if (!isDisalbedElement(pre)) {
    if (isComponent(pre)) {
      // 组件
      destoryInstance(pre.$node);
      pre.$instance.onDestroy?.();
    } else if (isArray(pre)) {
      pre.forEach(item => {
        destoryInstance(item);
      });
    } else if (isElement(pre)) {
      // view
      destoryInstance(pre.children);
    }
  }
}

// next
// { createtor, children, }
// createNode上面更新实例

function updateInstance(pre, next) {
  next.$instance = pre.$instance;
  next.$node = pre.$node;
  next.$instance.props = next.props;
  // pre.props = next.props;
  // pre.$instance.props = next.props;
  renderNode(next);
}
function renderNode(next) {
  const $node = next.$instance.render?.();
  next.$node = patchNode(next.$node, $node);
}
function patchNode(preNode, nextNode) {
  // console.log("-----", preNode, nextNode);
  // undefined null
  // string number
  // array
  // class component
  // view node
  if (isDisalbedElement(nextNode)) {
    destoryInstance(preNode);
  } else if (isElement(nextNode)) {
    if (isElement(preNode)) {
      patchNode(preNode?.children, nextNode.children);
    } else {
      destoryInstance(preNode);
      patchNode(null, nextNode.children);
    }
  } else if (isComponent(nextNode)) {
    if (preNode && preNode.createtor === nextNode.createtor && preNode.props?.key === nextNode.props?.key) {
      updateInstance(preNode, nextNode);
    } else {
      destoryInstance(preNode);
      createInstance(nextNode);
    }
  } else if (isArray(nextNode)) {
    nextNode.nodeMap = new Map();
    if (isArray(preNode)) {
      for (let i = 0; i < nextNode.length; i++) {
        // diff array
        const nextChildNode = nextNode[i];
        const key = nextChildNode?.props?.key || i;
        nextNode.nodeMap.set(key, nextChildNode);
        patchNode(preNode.nodeMap.get(key), nextChildNode);
      }
    } else {
      destoryInstance(preNode);
      for (let i = 0; i < nextNode.length; i++) {
        const nextChildNode = nextNode[i];
        const key = nextChildNode?.props?.key || i;
        nextNode.nodeMap.set(key, nextChildNode);
        patchNode(null, nextNode[i]);
      }
    }
  }
  return nextNode;
}

class Engine {
  constructor($app) {
    this.$app = $app;
    if (this.checkRunTime()) {
      this.$loader = new Loader();
      this.$loader.loadConfig().catch(error => alert("config.json不存在" + error)).then(config => this.init(config));
    } else {
      alert("不能直接运行index.html 或者 Chrome版本太老");
    }
  }
  checkRunTime() {
    if (location.protocol === "file:" || !navigator.userAgentData) {
      return false;
    } else {
      return true;
    }
  }
  init(config) {
    document.title = config.title;
    this.$config = config; // 游戏配置，不允许更改

    this.$state = {
      save: Object.create(null)
    }; // 游戏存档，可以修改

    this.$loader.init(config); // 资源加载器

    this.$sound = new Sound(config, this.$loader); // 音频控制器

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
    cancelAnimationFrame(this.$requestAnimationId);
  }
  gameStart() {
    const next = () => {
      this.$requestAnimationId = requestAnimationFrame(() => {
        this.gameKeyFrame();
        next();
      });
    };
    next();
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
