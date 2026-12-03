// 全局唯一视觉语言：深色面板 + 金色标题/数值 + 浅色文字 + 细边框。
// 弹窗、场景、游戏内 HUD、提示条全部从这里取色与字号，避免各处写死导致风格漂移。
// 引擎把 style 直接赋给 Canvas 上下文，所以颜色用 CSS 字符串、对齐用 textAlign。
const PANEL = {
  panel: "#0d1017",
  header: "rgba(255,255,255,0.10)",
  line: "rgba(255,255,255,0.18)",
  divider: "rgba(255,255,255,0.45)",
  stripe: "rgba(255,255,255,0.035)",
  gold: "#ffd166",
  goldBg: "rgba(255,209,102,0.18)",
  text: "#d7dde5",
  muted: "#9aa5b1",
  on: "#8ce99a",
  onBg: "rgba(140,233,154,0.16)",
  off: "#adb5bd",
  offBg: "rgba(255,255,255,0.05)",
  emptyBg: "rgba(255,255,255,0.03)",
  danger: "#ff8787",
  dangerBg: "rgba(255,135,135,0.12)",
  // HUD 与提示条叠在地图上，用带透明度的面板色，既统一又不完全遮住画面
  hudBg: "rgba(13,16,23,0.78)",
  toastBg: "rgba(13,16,23,0.88)",
  overlay: "rgba(0,0,0,0.5)"
};

// 主框 / 分区条 / 按钮的边框规格，避免各弹窗各自写 {width,color} 漂移。
const PANEL_BORDER = {
  width: 2,
  color: PANEL.divider
};
const BUTTON_BORDER = {
  width: 1,
  color: PANEL.line
};
const ACTIVE_BORDER = {
  width: 1,
  color: PANEL.gold
};
const ON_BORDER = {
  width: 1,
  color: PANEL.on
};
const OFF_BORDER = {
  width: 1,
  color: PANEL.off
};

// 字号统一表：组件只引用常量，不再出现 13px/14px/16px/24px 等散落写法。
const SMALL_FONT = "13px 楷体";
const LIST_FONT = "14px 楷体";
const SECTION_FONT = "15px 楷体";
const BUTTON_FONT = "16px 楷体";
const DIALOG_FONT = "20px 楷体";
const TITLE_FONT = "20px 楷体";
const HUD_FONT = "24px 楷体";
const HUD_FONT_SM = "16px 楷体";
const MOVIE_FONT = "25px 楷体";
const SCENE_FONT = "64px 楷体";
const HERO_FONT = "128px 楷体";

var FPS = {
  onCreate() {
    this.attr = {
      style: {
        textAlign: 'right',
        textBaseline: 'top',
        font: SMALL_FONT,
        fillStyle: PANEL.muted
      },
      position: {
        x: this.$config.screen.width
      },
      text: ''
    };
  },
  getFps() {
    const timeStamp = performance.now();
    if (this.timeStamp) {
      this.attr.text = (1000 / (timeStamp - this.timeStamp)).toFixed() + 'fps';
    }
    this.timeStamp = timeStamp;
  },
  render() {
    const settings = this.$state.save && this.$state.save.settings;
    if (settings && settings.showFps === false) {
      return null;
    }
    this.getFps();
    return this.$createElement("view", this.attr);
  }
};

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

var Msg = {
  onMessage(data) {
    const {
      width
    } = this.$config.screen;
    data = data + "";
    // 中文按 2 个字符宽度算，提示框随文案伸缩，避免长消息溢出。
    const boxWidth = Math.max(5, Math.ceil(calcLength(data) / 2) + 1);
    const msg = {
      message: data,
      tick: 60,
      messageStyle: {
        position: {
          x: width / 2
        },
        width: boxWidth,
        border: BUTTON_BORDER
      }
    };
    this.messages.unshift(msg);
  },
  onCreate() {
    this.messages = [];
    this.$event.on("message", this.onMessage);
  },
  onDestroy() {
    this.$event.off("message", this.onMessage);
  },
  calc() {
    this.messages = this.messages.filter(config => {
      config.tick--;
      return config.tick > 0;
    });
  },
  render() {
    this.calc();
    return this.messages.map((config, index) => {
      const {
        message,
        messageStyle,
        tick
      } = config;
      const style = {
        globalAlpha: tick / 60,
        font: BUTTON_FONT,
        fillStyle: PANEL.text
      };
      return this.$createElement("view", {
        style: style,
        align: "center",
        text: message,
        position: messageStyle.position,
        size: {
          height: 1,
          width: messageStyle.width
        },
        bgColor: PANEL.toastBg,
        border: messageStyle.border
      });
    });
  }
};

// 人物对话：收到 talk 事件后逐句显示，点击翻页，读完后继续事件链。
// 注意事件总线回调签名是 (data, mixin, next)，不是 ($state, data, next)。
var Talk = {
  onCreate() {
    this.talks = null;
    this.index = 0;
    this.next = null;
    this.onTalk = this.onTalk.bind(this);
    this.onClick = this.onClick.bind(this);
    this.clearTalk = this.clearTalk.bind(this);
    this.$event.on("talk", this.onTalk);
    // 对话中途换层 / 回标题：丢弃未读完的对话与续接回调，释放 talking 冻结，
    // 否则 Floor.modalOpen() 会一直返回 true，地图永久无法移动。
    this.$event.on("gotoMap", this.clearTalk);
    this.$event.on("gotoTitle", this.clearTalk);
  },
  // 场景切换时的静默清理：不调用 next（换层后旧事件链已无意义）
  clearTalk() {
    this.talks = null;
    this.index = 0;
    this.next = null;
    this.$state.talking = false;
  },
  onTalk(data, mixin, next) {
    const list = Array.isArray(data) ? data : [data];
    this.talks = list;
    this.index = 0;
    this.next = typeof next === "function" ? next : null;
    // 对话期间冻结地图移动：事件链的 next 指向触发对话的那一格，
    // 若玩家边看剧情边走开，后续 getItems/removeBlock 会在错误位置继续。
    this.$state.talking = true;
  },
  onClick(e) {
    // 对话盒盖住了地图底部，点击不要冒泡到下层节点
    e && (e.cancelBubble = true);
    if (!this.talks) {
      return true;
    }
    this.index++;
    if (this.index >= this.talks.length) {
      const next = this.next;
      this.talks = null;
      this.index = 0;
      this.next = null;
      this.$state.talking = false;
      next && next();
    }
    return true;
  },
  onDestroy() {
    // 组件被换层/回标题销毁时，若对话还没读完也要释放冻结标记
    this.$state.talking = false;
    this.$event.off("talk", this.onTalk);
    this.$event.off("gotoMap", this.clearTalk);
    this.$event.off("gotoTitle", this.clearTalk);
  },
  render() {
    if (!this.talks || !this.talks.length) {
      return null;
    }
    const {
      width,
      height
    } = this.$config.screen;
    const boxWidth = width - 2;
    const boxHeight = 4;
    const text = this.talks[this.index] || "";
    // Canvas 不自动折行，按显式 \n 拆行
    const lines = String(text).split("\n");
    return this.$createElement("view", {
      position: {
        x: 1,
        y: height - boxHeight - 1
      },
      size: {
        width: boxWidth,
        height: boxHeight
      },
      bgColor: PANEL.panel,
      border: PANEL_BORDER,
      style: {
        font: DIALOG_FONT,
        fillStyle: PANEL.text
      },
      onClick: this.onClick
    }, lines.map((line, i) => this.$createElement("view", {
      key: i,
      text: line,
      position: {
        x: 0.4,
        y: 0.4 + i * 1.1
      },
      size: {
        width: boxWidth - 0.8,
        height: 1
      },
      style: {
        font: DIALOG_FONT,
        textAlign: "left",
        fillStyle: PANEL.text
      }
    })), this.$createElement("view", {
      text: this.index < this.talks.length - 1 ? "▼" : "▼ 完成",
      position: {
        x: boxWidth - 2,
        y: boxHeight - 1
      },
      size: {
        width: 1.6,
        height: 1
      },
      style: {
        font: DIALOG_FONT,
        textAlign: "right",
        fillStyle: PANEL.gold
      }
    }));
  }
};

var Progress = {
  onCreate() {
    const {
      $config
    } = this;
    const y = 9;
    const width = 7;
    const height = 0.2;
    this.progressBar = {
      align: "center",
      position: {
        x: $config.screen.width / 2,
        y
      },
      size: {
        width,
        height
      },
      bgColor: PANEL.offBg,
      border: BUTTON_BORDER
    };
    this.progress = {
      size: {
        height
      },
      bgColor: PANEL.gold
    };
  },
  getProgressOn() {
    const {
      $loader
    } = this;
    const rate = $loader.total ? $loader.loaded / $loader.total : 0;
    this.progress.size.width = this.progressBar.size.width * rate;
  },
  render() {
    this.getProgressOn();
    const {
      progressBar,
      progress
    } = this;
    return this.$createElement("view", progressBar, this.$createElement("view", progress));
  }
};

var Loading = {
  onCreate() {
    this.textProps = {
      position: {
        x: this.$config.screen.width / 2,
        y: 4
      },
      text: "Loading",
      style: {
        font: HERO_FONT,
        fillStyle: PANEL.gold
      }
    };
  },
  render() {
    return this.$createElement("view", null, this.$createElement("view", this.textProps), this.$createElement(Progress, null));
  }
};

var Select = {
  onCreate() {
    const {
      activeIndex = 0
    } = this.props;
    this.activeIndex = activeIndex;
    // 选项框尺寸可由调用方通过 optionSize 覆盖（商店选项文字较长需要更宽的框）。
    // 未指定时沿用旧行为：宽取 style.width（标题页=3），高=1。
    const optionSize = this.props.optionSize || {};
    this.optionSize = {
      width: optionSize.width || this.props?.style?.width || 3,
      height: optionSize.height || 1,
      font: optionSize.font || null,
      // 引擎 drawBorder 只认 { width, color }；边框与选中态统一走主题，
      // 不再出现黑底上的白色描边。
      border: optionSize.border || BUTTON_BORDER,
      activeBorder: optionSize.activeBorder || ACTIVE_BORDER,
      // 选项之间的额外空隙（格）。标题页「开始」「继续」要留 0.3 格，
      // 商店选项原本是 0.85 高的框配 1 格行距（等价 gap 0.15）。
      gap: optionSize.gap ?? 0
    };
  },
  // 选中项可以被外部受控：props.activeIndex 变化时同步内部状态。
  // 标题页据此在「有存档 → 高亮继续 / 无存档 → 高亮开始」之间切换。
  onUpdate(props, prevProps) {
    if (props.activeIndex !== undefined && props.activeIndex !== prevProps?.activeIndex) {
      this.activeIndex = props.activeIndex;
    }
  },
  onChange() {
    this.props.onChange?.(this.props.options[this.activeIndex], this.activeIndex);
  },
  onConfirm() {
    const option = this.props.options[this.activeIndex];
    if (option) {
      this.props.onConfirm?.(option, this.activeIndex);
    }
  },
  onClick(e) {
    // 商店选项嵌在 Modal 里：不阻断冒泡会继续命中遮罩的 onClose，
    // 导致刚兑换完商店就被关掉（真实点击才暴露，直接调 handler 不会）。
    e.cancelBubble = true;
    this.activeIndex = e.props.index;
    this.onConfirm();
  },
  onMouseMove({
    props
  }) {
    this.activeIndex = props.index;
    this.onChange();
  },
  render() {
    const {
      width,
      height,
      font,
      border,
      activeBorder,
      gap
    } = this.optionSize;
    // 文字水平居中靠 context.textAlign=center（见 Draw.drawTextAt），
    // 需要 view 自身带 size.width 才会按框宽偏移到中心；垂直居中用 middle。
    const baseStyle = {
      textAlign: "center",
      textBaseline: "middle",
      font: font || BUTTON_FONT
    };
    // 行距 = 框高 + 额外空隙。gap 为 0 时等价于旧的「每项占 1 格」。
    const rowHeight = height + gap;
    const selects = this.props.options.map(({
      text
    }, index) => {
      const active = index === this.activeIndex;
      const y = index * rowHeight;
      // 命中判定是像素级的（EventStream.calcEvent 按画布坐标比对矩形），
      // 所以小数行距既能精确点到，也不会出现「看得见点不到」。
      const select = this.$createElement("view", {
        text: text,
        position: {
          x: 0,
          y
        },
        size: {
          height,
          width
        },
        border: active ? activeBorder : border,
        bgColor: active ? PANEL.goldBg : PANEL.offBg,
        style: {
          ...baseStyle,
          fillStyle: active ? PANEL.gold : PANEL.text
        },
        index: index,
        onClick: this.onClick
      });
      return select;
    });
    return this.$createElement("view", this.props, selects);
  }
};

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

function convertPropertyStr(str) {
  const o = {};
  str.split('&').forEach(str => {
    const arr = str.split('.');
    if (arr.length === 1) {
      arr.unshift('');
    }
    const [context, propertyStr] = arr;
    o[context] = {};
    propertyStr.split(';').forEach(v => {
      const [key, value] = v.split(':');
      o[context][key] = Number(value) || 0;
    });
  });
  return o;
}

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function saveGame$1(save) {
  return setStorage('game', save);
}
function loadGame$1() {
  return getStorage('game');
}

// 六个独立存档位。保留上面的 game 键作为「继续」用的最近存档镜像，
// 旧存档/旧流程不受影响。
const SLOT_KEY = 'gameSlots';
const SLOT_COUNT = 6;

// 只认结构完整的槽位：旧版本/手工改过的 localStorage 可能留下 { savedAt } 之类
// 缺 save 的残片，直接渲染会在 SaveSlots 读 data.mapId 时抛异常并停掉渲染循环。
const validSlot = slot => slot && slot.save && typeof slot.save === 'object' ? slot : null;
function listSlots() {
  const raw = getStorage(SLOT_KEY) || {};
  return Array.from({
    length: SLOT_COUNT
  }, (_, index) => validSlot(raw[index]));
}
function saveSlot(index, data, shot) {
  const raw = getStorage(SLOT_KEY) || {};
  raw[index] = {
    save: clone(data),
    shot: shot || null,
    savedAt: Date.now()
  };
  setStorage(SLOT_KEY, raw);
  return raw[index];
}
function loadSlot(index) {
  const raw = getStorage(SLOT_KEY);
  return validSlot(raw && raw[index]);
}
function clearSlot(index) {
  const raw = getStorage(SLOT_KEY) || {};
  delete raw[index];
  setStorage(SLOT_KEY, raw);
}

// 是否有任何可用存档：「最近存档」镜像或 6 个槽位任一非空。
// 标题页据此决定默认高亮「开始」还是「继续」，每帧都会问一次，
// 所以这里只做轻量检查：镜像只判断 key 是否存在，不整包 JSON.parse。
function hasAnySave() {
  try {
    if (localStorage.getItem('game')) {
      return true;
    }
    const raw = localStorage.getItem(SLOT_KEY);
    if (!raw) {
      return false;
    }
    const parsed = JSON.parse(raw);
    return Object.keys(parsed).some(key => validSlot(parsed[key]));
  } catch (e) {
    return false;
  }
}

// 最近写入的槽位（按 savedAt 取最新），用于镜像缺失时「继续」的兜底。
function latestSlot() {
  const raw = getStorage(SLOT_KEY) || {};
  let best = null;
  Object.keys(raw).forEach(key => {
    const slot = validSlot(raw[key]);
    if (slot && (!best || (slot.savedAt || 0) > (best.savedAt || 0))) {
      best = slot;
    }
  });
  return best;
}
const setSave$1 = ($state, data, next) => {
  Object.entries(data).forEach(([context, keyValues]) => {
    const saveData = context ? $state.save[context] : $state.save;
    return Object.entries(keyValues).forEach(([key, value]) => {
      saveData[key] = (saveData[key] || 0) + value;
    });
  });
  next && next();
};
const checkSave$1 = ($state, data) => {
  return Object.entries(data).every(([context, keyValues]) => {
    const saveData = context ? $state.save[context] : $state.save;
    return Object.entries(keyValues).every(([key, value]) => {
      return (saveData[key] || 0) + value >= 0;
    });
  });
};
const setSaveByStr$1 = ($state, data, next) => {
  setSave$1($state, convertPropertyStr(data), next);
};
const checkSaveByStr$1 = ($state, data) => {
  return checkSave$1($state, convertPropertyStr(data));
};

var Title = {
  onCreate() {
    this.textProps = {
      position: {
        x: this.$config.screen.width / 2,
        y: 4
      },
      text: this.$config.title,
      // 金色标题直接落在地图背景上，不再用刺眼的纯红底
      style: {
        font: HERO_FONT,
        fillStyle: PANEL.gold
      }
    };
    this.style = {
      font: BUTTON_FONT
    };
    this.position = {
      x: this.$config.screen.width / 2,
      y: 8
    };
    this.options = [{
      text: "开始",
      event: "startGame"
    }, {
      text: "继续",
      event: "loadGame"
    }];

    // 默认选中项：有存档时高亮「继续」，没有则高亮「开始」。
    // 实际取值在 render 里按节流刷新（见 refreshDefaultIndex），
    // 因为标题组件在标题页停留期间不会重建，只靠 onCreate 会漏掉
    // 「刚存完档回到标题」这类变化。
    this.defaultIndex = hasAnySave() ? 1 : 0;
    this.checkedAt = 0;
  },
  // 存档存在与否会随「存/读档、清除槽位」变化。localStorage 读取有成本，
  // 每帧都读不划算，这里按 500ms 节流刷新一次即可。
  refreshDefaultIndex() {
    const now = Date.now();
    if (now - this.checkedAt < 500) {
      return;
    }
    this.checkedAt = now;
    this.defaultIndex = hasAnySave() ? 1 : 0;
  },
  onConfirm({
    event
  }) {
    if (event) {
      this.$event.emit(event);
    }
  },
  render() {
    this.refreshDefaultIndex();
    return this.$createElement("view", null, this.$createElement("view", this.textProps), this.$createElement(Select, {
      style: this.style,
      position: this.position,
      size: {
        height: 5,
        width: 3
      },
      align: "center",
      activeIndex: this.defaultIndex,
      optionSize: {
        width: 3,
        height: 1,
        gap: 0.3
      },
      options: this.options,
      onConfirm: this.onConfirm
    }));
  }
};

function _extends() {
  return _extends = Object.assign ? Object.assign.bind() : function (n) {
    for (var e = 1; e < arguments.length; e++) {
      var t = arguments[e];
      for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]);
    }
    return n;
  }, _extends.apply(null, arguments);
}

var ScrollText = {
  onCreate() {
    const {
      text
    } = this.$state.map;
    this.textArr = text.split("\n");
    const screenWidth = this.$config.screen.width;
    const screenHeight = this.$config.screen.height;
    this.scrollSpeed = 1;
    this.lineHeight = 1.5;
    this.scrollText = {
      position: {
        x: 1,
        y: 13
      },
      style: {
        font: SECTION_FONT,
        textAlign: "left",
        textBaseline: "top",
        fillStyle: PANEL.text
      }
    };
    this.continueMessage = {
      align: "center",
      verticalAlign: "middle",
      style: {
        font: SCENE_FONT,
        fillStyle: PANEL.gold
      },
      // 命中判定按 size 的宽高计算；原来注释掉导致宽高为 0，
      // 「点击继续」永远无法命中，通关/序章卡死。给足按钮尺寸。
      size: {
        width: 8,
        height: 2
      },
      position: {
        x: screenWidth / 2,
        y: screenHeight / 2
      },
      bgColor: PANEL.panel,
      border: PANEL_BORDER
    };
    this.max = this.textArr.length * this.lineHeight;
  },
  // 地图的 events 是明确的场景出口：MT_END 配了 gotoTitle，MT_START 配了
  // loadMap→MT1。旧实现无条件 startGame，会重置整局存档（通关后点继续
  // 直接从头再来），也让剧情出口完全失效。这里按事件链顺序分发。
  onClick() {
    const events = this.$state.map && this.$state.map.events;
    if (!Array.isArray(events) || !events.length) {
      // 没有声明出口时回标题是安全兜底，绝不擅自清空存档
      this.$event.emit("gotoTitle");
      return;
    }
    this.runEvents(0, events);
  },
  runEvents(i, events) {
    const e = events[i];
    if (!e) {
      return;
    }
    const next = () => this.runEvents(i + 1, events);
    const {
      type,
      data
    } = e;
    if (type === "battle" || type === "enemy" || type === "talk") {
      // 异步事件：续接交给 handler 完成后回调
      this.$event.emit(type, data, next);
      return;
    }
    if (type === "loadMap" || type === "gotoMap") {
      // 切场景会销毁本组件，next 无意义；loadMap handler 内部转 gotoMap
      this.$event.emit(type, data);
      return;
    }
    if (type === "playSound") {
      this.$event.emit("playSound", e);
    } else {
      this.$event.emit(type, data);
    }
    next();
  },
  renderContinue() {
    return this.$createElement("view", _extends({}, this.continueMessage, {
      onClick: this.onClick,
      text: "\u70B9\u51FB\u7EE7\u7EED"
    }));
  },
  renderScrollText() {
    const {
      lineHeight
    } = this;
    return this.$createElement("view", this.scrollText, this.textArr.map((text, index) => this.$createElement("view", {
      position: {
        y: index * lineHeight
      },
      text: text
    })));
  },
  render() {
    const scrollTextStyle = this.scrollText.position;
    if (scrollTextStyle.y + this.max > 0) {
      scrollTextStyle.y -= this.scrollSpeed;
    } else {
      this.ready = true;
    }
    return this.ready ? this.renderContinue() : this.renderScrollText();
  }
};

const DEFAULT_DURATION = 2600;

// 数据驱动的过场场景：地图 JSON 里写 movie 数组即可，每帧可配 image / text / duration。
// 自动按 duration 播放，点击可提前推进；最后一帧结束后跳到 nextMapId（默认 MT0）。
var Movie = {
  onCreate() {
    const map = this.$state.map || {};
    this.frames = Array.isArray(map.movie) ? map.movie.map(frame => typeof frame === "string" ? {
      text: frame
    } : frame || {}) : [];
    this.nextMapId = map.nextMapId || "MT0";
    this.index = 0;
    this.startedAt = Date.now();
    // 空 movie 数组在 Game/index.jsx 里仍会走本场景。旧实现直接 finished=true
    // 且 render 返回 null，既无可点击节点也不会推进，玩家卡在纯黑屏。
    // 改成渲染一个可点击的兜底出口，点一下就去 nextMapId。
    this.empty = this.frames.length === 0;
    this.finished = false;
  },
  currentDuration() {
    const frame = this.frames[this.index] || {};
    return frame.duration > 0 ? frame.duration : DEFAULT_DURATION;
  },
  next() {
    if (this.finished) {
      return;
    }
    this.index += 1;
    if (this.index >= this.frames.length) {
      this.finished = true;
      this.$event.emit("gotoMap", {
        mapId: this.nextMapId
      });
      return;
    }
    this.startedAt = Date.now();
  },
  tick() {
    if (this.finished) {
      return;
    }
    if (Date.now() - this.startedAt >= this.currentDuration()) {
      this.next();
    }
  },
  onClick(e) {
    e.cancelBubble = true;
    this.next();
  },
  renderLines(text) {
    return String(text || "").split("\n").map((line, index) => this.$createElement("view", {
      text: line,
      position: {
        x: 0,
        y: index * 1.3
      },
      style: {
        font: MOVIE_FONT,
        textAlign: "center",
        fillStyle: PANEL.text
      }
    }));
  },
  renderEmpty() {
    const screen = this.$config.screen;
    return this.$createElement("view", {
      position: {
        x: 0,
        y: 0
      },
      size: {
        width: screen.width,
        height: screen.height
      },
      bgColor: PANEL.panel,
      onClick: e => {
        e.cancelBubble = true;
        this.$event.emit("gotoMap", {
          mapId: this.nextMapId
        });
      }
    }, this.$createElement("view", {
      align: "center",
      verticalAlign: "middle",
      position: {
        x: screen.width / 2,
        y: screen.height / 2
      },
      text: "\u70B9\u51FB\u7EE7\u7EED",
      style: {
        font: BUTTON_FONT,
        fillStyle: PANEL.gold
      }
    }));
  },
  render() {
    if (this.empty) {
      return this.renderEmpty();
    }
    this.tick();
    if (this.finished) {
      return null;
    }
    const frame = this.frames[this.index] || {};
    const screen = this.$config.screen;
    const lines = this.renderLines(frame.text);
    const lineHeight = 1.3;
    const textHeight = Math.max(1, lines.length * lineHeight);
    return this.$createElement("view", {
      position: {
        x: 0,
        y: 0
      },
      size: {
        width: screen.width,
        height: screen.height
      },
      bgColor: PANEL.panel,
      onClick: this.onClick
    }, frame.image && this.$createElement("view", {
      image: frame.image,
      position: {
        x: 0,
        y: 0
      },
      size: {
        width: screen.width,
        height: screen.height
      }
    }), this.$createElement("view", {
      align: "center",
      verticalAlign: "middle",
      position: {
        x: screen.width / 2,
        y: (screen.height - textHeight) / 2
      }
    }, lines), this.$createElement("view", {
      align: "center",
      text: "\u70B9\u51FB\u7EE7\u7EED",
      position: {
        x: screen.width / 2,
        y: screen.height - 2
      },
      style: {
        font: BUTTON_FONT,
        fillStyle: PANEL.gold
      }
    }));
  }
};

// 状态栏各条目仅取值与图标帧不同，其余布局/事件完全一致。
// 直接 gotoMap 到某层（调试/剧情跳转）时存档可能还没初始化，
// 取值保持防御性，避免状态栏读 undefined.lv 把整帧渲染打断。
const hero = save => save && save.hero || {};
const items = save => save && save.items || {};
const STATUS_ROWS = [{
  sy: 2,
  value: save => hero(save).lv || 0,
  describe: v => `等级：${v} 级`
}, {
  sy: 3,
  value: save => hero(save).hp || 0,
  describe: v => `当前生命：${v} 点`
}, {
  sy: 4,
  value: save => hero(save).atk || 0,
  describe: v => `当前攻击力：${v} 点`
}, {
  sy: 5,
  value: save => hero(save).def || 0,
  describe: v => `当前防御力：${v} 点`
}, {
  sy: 6,
  value: save => hero(save).exp || 0,
  describe: v => `当前经验：${v} 点`
}, {
  sy: 7,
  value: save => save && save.money || 0,
  describe: v => `持有金币：${v} 枚`
}, {
  sy: 8,
  value: save => items(save).yellowKey || 0,
  describe: v => `持有黄钥匙：${v} 把`
}, {
  sy: 9,
  value: save => items(save).blueKey || 0,
  describe: v => `持有蓝钥匙：${v} 把`
}, {
  sy: 10,
  value: save => items(save).redKey || 0,
  describe: v => `持有红钥匙：${v} 把`
}];
var StatusBar = {
  onCreate() {
    this.wrapProps = {
      position: {
        x: 1,
        y: 1
      },
      style: {
        font: HUD_FONT
      }
    };
  },
  onClick({
    props
  }) {
    const {
      event,
      data
    } = props;
    if (event) {
      this.$event.emit(event, data);
    }
  },
  render() {
    const {
      wrapProps,
      $state
    } = this;
    const {
      save
    } = $state;
    const size = {
      width: 1,
      height: 1
    };

    // 条目之间留 0.2 格间隙；整列在可用高度内垂直居中，
    // 让顶部与底部各留同样宽的缝隙，不再把最后一项贴死在底墙上。
    // 引擎命中已改为像素级判定，小数行距不会造成点击错位。
    const gap = 0.2;
    const usableHeight = this.$config.screen.height - 2; // 从 y=1 到底部墙 y=height-1
    const rowsHeight = STATUS_ROWS.length + (STATUS_ROWS.length - 1) * gap;
    const firstY = (usableHeight - rowsHeight) / 2;
    return this.$createElement("view", wrapProps, STATUS_ROWS.map(({
      sy,
      value,
      describe
    }, index) => this.$createElement("view", {
      position: {
        y: firstY + index * (1 + gap)
      },
      size: {
        width: 4,
        height: 1
      },
      event: "message",
      data: describe(value(save)),
      onClick: this.onClick
    }, this.$createElement("view", {
      image: "icons",
      size: size,
      sposition: {
        sy
      }
    }), this.$createElement("view", {
      position: {
        x: 1.5
      },
      size: {
        height: 1,
        width: 2.5
      },
      bgColor: PANEL.hudBg,
      text: value(save),
      style: {
        fillStyle: PANEL.gold
      }
    }))));
  }
};

// 楼层名统一出口。
//
// 第23层有三条支线：南（主线，通往地下层）、西（炎之灵杖）、东（心之灵杖）。
// 所以 MT23s 就是普通的「第23层」，MT23w/MT23e 用元素名而不是「东/西」，
// 各处（操作栏、罗盘、存档槽位、本层情报）都走这里，避免各写一份后互相漂移。
const SPECIAL_NAMES = {
  MT23s: "第23层",
  MT23w: "第23层 炎",
  MT23e: "第23层 心"
};

// 地图 JSON 还没加载时的兜底（罗盘/存档列表会按需拉取地图，名字可能晚一帧到）
function fallbackFloorName(mapId) {
  if (!mapId) {
    return "未知楼层";
  }
  if (SPECIAL_NAMES[mapId]) {
    return SPECIAL_NAMES[mapId];
  }
  if (mapId === "MT0") {
    return "序章";
  }
  if (mapId === "MT24") {
    return "地下层";
  }
  const matched = /^MT(\d+)([esw])?$/.exec(mapId);
  if (!matched) {
    return mapId;
  }
  const direction = {
    e: "东",
    w: "西",
    s: "南"
  }[matched[2]];
  return `第${Number(matched[1])}层${direction ? `·${direction}` : ""}`;
}

// 取楼层名：特殊命名优先，其次地图 JSON 的 name，最后兜底
function getFloorName(mapId, map) {
  if (!mapId) {
    return "未知楼层";
  }
  if (SPECIAL_NAMES[mapId]) {
    return SPECIAL_NAMES[mapId];
  }
  const name = map && map.name;
  return name || fallbackFloorName(mapId);
}

var OperationBar = {
  onCreate() {
    this.wrapProps = {
      position: {
        x: 18,
        y: 1
      },
      style: {
        font: HUD_FONT
      },
      // 保留空 handler：该 view 需占据命中区域，删掉会改变点击分发
      onClick() {}
    };
  },
  onClick({
    props
  }) {
    const {
      event,
      data
    } = props;
    if (event) {
      this.$event.emit(event, data);
    }
  },
  render() {
    const {
      mapId
    } = this.$state;
    const map = this.$loader.getResource("maps")[mapId];
    // 楼层名统一走 floorName（23 层三条支线用「炎 / 心」而不是「东 / 西」）
    const floorName = getFloorName(mapId, map);
    const rowProperty = [{
      // 游戏标题：点击打开「关于魔塔」弹窗（简介 + 冒险概况 + 返回标题）
      text: this.$config.title,
      sposition: {
        sy: 0
      },
      event: "toggleShowAbout"
    }, {
      // 当前楼层名：点击打开「本层情报」弹窗。MT23e/s/w 都叫「第23层·X」，
      // 比普通层名长，用 fontSize 字段给文字区单独设小字号，避免溢出右栏。
      text: floorName,
      fontSize: floorName.length > 4 ? HUD_FONT_SM : HUD_FONT,
      sposition: {
        sy: 1
      },
      event: "toggleShowFloorInfo"
    }, {
      // 怪物图鉴入口：文案改为「洞察」，更贴合"查看情报"的意思
      text: "洞察",
      sposition: {
        sy: 11
      },
      event: "toggleShowEnemyInfo"
    }, {
      text: "罗盘",
      sposition: {
        sy: 12
      },
      event: "toggleShowCompass"
    }, {
      text: "商店",
      sposition: {
        sy: 13
      },
      event: "toggleShowShopList"
    }, {
      text: "物品",
      sposition: {
        sy: 17
      },
      event: "toggleShowInventory"
    }, {
      text: "读档",
      sposition: {
        sy: 15
      },
      event: "toggleLoadSlots"
    }, {
      text: "存档",
      sposition: {
        sy: 14
      },
      event: "toggleSaveSlots"
    }, {
      text: "设置",
      sposition: {
        sy: 16
      },
      event: "toggleShowConfig"
    }];
    const size = {
      width: 1,
      height: 1
    };

    // 与状态栏一致：条目间留 0.2 格间隙，整列在可用高度内垂直居中，
    // 顶部与底部各留同样宽的缝隙，不再把最后一项贴死在底墙上。
    // 命中判定现在是像素级的，小数行距同样能精确点到。
    const gap = 0.2;
    const usableHeight = this.$config.screen.height - 2; // 从 y=1 到底部墙 y=height-1
    const rowsHeight = rowProperty.length + (rowProperty.length - 1) * gap;
    const firstY = (usableHeight - rowsHeight) / 2;
    return this.$createElement("view", this.wrapProps, rowProperty.map(({
      sposition,
      text,
      event,
      data,
      fontSize
    }, index) => {
      return this.$createElement("view", {
        position: {
          y: firstY + index * (1 + gap)
        },
        size: {
          width: 4,
          height: 1
        },
        event: event,
        data: data,
        onClick: this.onClick
      }, this.$createElement("icon", {
        image: "icons",
        size: size,
        sposition: sposition
      }), this.$createElement("text", {
        position: {
          x: 1.5
        },
        size: {
          height: 1,
          width: 2.5
        },
        style: {
          font: fontSize || HUD_FONT,
          fillStyle: PANEL.text,
          textAlign: "center"
        }
        // text={text}
        ,
        bgColor: PANEL.hudBg
      }, text));
    }));
  }
};

var BlueWall = {
  render() {
    return this.$createElement("view", null, this.$createElement("view", {
      size: {
        width: this.$config.screen.width,
        height: 1
      },
      bgImage: "Background/blueWall.png"
    }), this.$createElement("view", {
      position: {
        y: this.$config.screen.height - 1
      },
      size: {
        width: this.$config.screen.width,
        height: 1
      },
      bgImage: "Background/blueWall.png"
    }), this.$createElement("view", {
      position: {
        y: 1
      },
      size: {
        width: 1,
        height: 13
      },
      bgImage: "Background/blueWall.png"
    }), this.$createElement("view", {
      position: {
        x: this.$config.screen.width - 1,
        y: 1
      },
      size: {
        width: 1,
        height: 13
      },
      bgImage: "Background/blueWall.png"
    }));
  }
};

// 图块/障碍在 mapsDestroyTerrains 与 blockRegistry 里的唯一键格式。
// 历史上有 String([mapId,x,y]) 与 [mapId,x,y].join(",") 两种写法，
// 结果相同但容易在新增代码时写偏，统一走这里。
const getBlockKey = (mapId, x, y) => [mapId, x, y].join(",");
function markDestroyed($state, key, next) {
  if (!$state.save.mapsDestroyTerrains) {
    $state.save.mapsDestroyTerrains = {};
  }
  if (key != null) {
    $state.save.mapsDestroyTerrains[key] = true;
  }
  next && next();
}

// 需要钥匙才能开的门（门本身是实心块：撞门时站在门前，不会踩上门格）
const KEY_DOORS = ["yellowDoor", "redDoor", "blueDoor"];

// 判断一个图块是不是「实心交互块」：
// 主角撞上去不能踩上该格，只能停在相邻格触发它的交互。
// - NPC（仙子/商人/老爷爷…）：撞上触发对话，人物不移动到 NPC 身上
// - 门：撞上先判钥匙，有钥匙开门、无钥匙弹提示，人物同样不移动到门格
function isSolidBlock(block) {
  if (!block || !block.data) {
    return false;
  }
  const {
    type,
    name
  } = block.data;
  if (type === "npcs") {
    return true;
  }
  if (type === "terrains" && KEY_DOORS.includes(name)) {
    return true;
  }
  return false;
}

// 战斗失败过的怪物：按「地图格」唯一标识记录，避免玩家战败后回头反复挑战同一只怪。
// key 由 getBlockKey(mapId,x,y) 生成，与 removeBlock / mapsDestroyTerrains 保持一致。

function isBattleFailed($state, key) {
  if (!key || !$state || !$state.save) {
    return false;
  }
  return !!$state.save.failedMonsters?.[key];
}
function markBattleFailed($state, key, name) {
  if (!key || !$state || !$state.save) {
    return;
  }
  if (!$state.save.failedMonsters) {
    $state.save.failedMonsters = {};
  }
  $state.save.failedMonsters[key] = {
    name: name || "",
    at: Date.now()
  };
}

// 击杀记录：按「地图格」记录被击败的怪物。
// 普通地形怪击杀后会被 removeBlock 摘掉（mapsDestroyTerrains 有标记），
// 但守门怪的事件链只移除别的格（开门），自身没有标记，
// 洞察图鉴无法据此判断「已死亡」。这里单独记一份，供图鉴过滤。
function markBattleKilled($state, key, name) {
  if (!key || !$state || !$state.save) {
    return;
  }
  if (!$state.save.killedMonsters) {
    $state.save.killedMonsters = {};
  }
  $state.save.killedMonsters[key] = {
    name: name || "",
    at: Date.now()
  };
}

// 预估一场战斗的胜负与耗血。战斗规则和 Battle.calc() 一致：勇士先手、
// 双方交替出手，杀死怪物需要 N=ceil(hp/伤害) 刀，怪物只反击 N-1 次。
// 打不过分两种情况：攻击破不了防（heroHit<=0），或预估掉血 >= 当前生命。
function predictBattle(hero, enemy) {
  const heroHp = Number(hero?.hp) || 0;
  const heroHit = Math.max(0, (Number(hero?.atk) || 0) - (Number(enemy?.def) || 0));
  const enemyHit = Math.max(0, (Number(enemy?.atk) || 0) - (Number(hero?.def) || 0));
  if (heroHit <= 0) {
    // 破不了防：即使怪物也破不了防，也是僵局而非胜利，不允许进入战斗。
    return {
      canWin: false,
      heroHit,
      enemyHit,
      hits: Infinity,
      counter: 0,
      damage: 0
    };
  }
  const hits = Math.max(0, Math.ceil((Number(enemy?.hp) || 0) / heroHit));
  const counter = Math.max(0, hits - 1);
  const damage = enemyHit * counter;
  return {
    canWin: heroHp > damage,
    heroHit,
    enemyHit,
    hits,
    counter,
    damage
  };
}

// 快速战斗结算：不弹战斗面板，直接按预估结果扣血、发经验金币、记击杀。
// 正常路径走不到 lose 分支（入口已提前拦截打不过的怪），这里保留兜底，
// 避免设置中途变化或外部直接调用时把勇士扣成负数。
function settleBattle($state, enemy, blockKey) {
  const save = $state && $state.save;
  const hero = save && save.hero;
  if (!hero || !enemy) {
    return {
      win: false,
      money: 0,
      exp: 0,
      damage: 0
    };
  }
  const name = enemy.cnName || enemy.name || "";
  const predict = predictBattle(hero, enemy);
  hero.hp = Math.max(0, (Number(hero.hp) || 0) - predict.damage);
  if (!predict.canWin) {
    hero.hp = Math.max(1, hero.hp);
    markBattleFailed($state, blockKey, name);
    return {
      win: false,
      money: 0,
      exp: 0,
      damage: predict.damage
    };
  }
  const money = Number(enemy.money) || 0;
  const exp = Number(enemy.exp) || 0;
  hero.exp = (Number(hero.exp) || 0) + exp;
  save.money = (Number(save.money) || 0) + money;
  if (save.stats) {
    save.stats.kills = (save.stats.kills || 0) + 1;
  }
  return {
    win: true,
    money,
    exp,
    damage: predict.damage
  };
}

// 开门动画：animates 图集里每种门都有 4 帧（门逐渐收窄变透明）。
// 第一帧与 terrains 里的静态门像素一致，切换时没有跳变。
const DOOR_FRAME_COUNT = 4;
const DOOR_FRAME_MS = 90;
function transform(value, $loader) {
  const mapInfo = $loader.getResource("mapping")[value];
  const {
    type,
    name
  } = mapInfo;
  const spritesInfo = $loader.getResource("sprites")[type][name];
  const typeToMaxTick = {
    animates: 4,
    terrains: 1,
    items: 1,
    npcs: 2,
    // mapping.dat 里怪物类型是 enemys（复数），原写成 enemy 导致怪物
    // 拿不到帧数、动画永远停在 sx=0
    enemys: 2,
    // boss 图集同样有两帧待机动画（魔龙/血影），MT24 的终局 Boss
    boss: 2
  };
  const maxTick = typeToMaxTick[type] || 1;
  const data = {
    ...spritesInfo,
    image: type,
    sy: spritesInfo.sy,
    type,
    name,
    cnName: spritesInfo.name,
    maxInterval: 10,
    maxTick
  };
  return data;
}
var EventBlock = {
  name: "EventBlock",
  onCreate() {
    // Floor 带 key=mapId，换层会重建此实例，onCreate 用当前层 props 算 key
    this.value = this.props.value;
    this.key = getBlockKey(this.$state.mapId, this.props.x, this.props.y);
    if (this.value) {
      this.data = transform(this.props.value, this.$loader);
      this.event = this.props.event || this.props.events;
    } else {
      this.event = this.props.event || this.props.events;
    }
    // 帧动画：怪物/NPC 两帧、animates 四帧。createLoop 由引擎每帧 render 驱动，
    // interval 控制切帧速度（约 8 帧切一次 ≈ 130ms），不会让整棵树重建变慢。
    this.spriteFrames = this.data && this.data.maxTick > 1 ? this.createLoop(0, this.data.maxTick - 1, 1, 8) : null;
    // 开门动画状态：{ start, row }。animates 图集里每种门都有 4 帧
    //（门逐渐收窄变透明），第一帧与 terrains 的静态门完全一致。
    this.doorAnim = null;
    this.doorTimer = null;
    this.$event.emit("registerBlock", {
      key: this.key,
      block: this
    });
  },
  onDestroy() {
    // 开门动画期间换层：立刻完成开门（钥匙已扣，门必须真的消失），
    // 否则玩家回来会发现门还在、钥匙却没了。
    if (this.doorTimer) {
      clearTimeout(this.doorTimer);
      this.doorTimer = null;
      this.$event.emit("removeBlock", this.key);
    }
    this.$event.emit("unregisterBlock", this.key);
  },
  // 执行事件链。list/i 为局部游标，不改写 this.event：
  // 原实现把 if 分支直接赋给 this.event，导致分支执行完就丢失后续事件，
  // 且再次触发时永远重放同一分支（仙子的多段条件对话因此错乱）。
  // 返回 false 表示事件拒绝这次进入（例如检查不通过、无钥匙）。
  // 任何同步 handler 显式返回 false 都会中止事件链，Floor 据此不让主角上格。
  runEvent(i = 0, list = this.event, done = null) {
    const e = list && list[i];
    if (!e) {
      done && done();
      return true;
    }
    const {
      data,
      type,
      condition,
      yes,
      no
    } = e;
    const next = () => this.runEvent(i + 1, list, done);
    // 战斗类事件带上当前图块 key，战斗失败时据此记录/拦截同一只怪。
    if (type === "battle" || type === "enemy") {
      this.$state.battleBlockKey = this.key;
    }
    if (type === "if") {
      // 原地图数据里 MT22 把否定分支写成 false 而不是 no，两种都兼容
      const branch = this.$event.emit("checkSaveByStr", condition) ? yes : no || e.false;
      if (Array.isArray(branch) && branch.length) {
        // 分支里的对话/战斗是异步的：把 next 作为 done 交给内层，等整条分支
        // （含翻页/战斗结束）走完才续接外层后续事件。绝不能在这里再调 next，
        // 否则外层事件会在对话还没读完时就全部跑完（标志位、后续对话全乱）。
        return this.runEvent(0, branch, next);
      }
      return next();
    } else if (type === "battle" || type === "enemy") {
      // 战斗是异步的：战斗面板关闭后才会执行回调，继续后续事件。
      // 地图 DSL 里守门怪用的是 enemy（data 为怪物 id），和 battle 一样必须
      // 把 next 交给 handler；否则门会在战斗还没打完时就被提前移除。
      // 若怪物已被标记为战败，handler 返回 false，这里必须原样回传，
      // 让 Floor 知道这次进入被拒绝，不要让主角踩上怪物格。
      const result = this.$event.emit(type, data, next);
      return result === false ? false : true;
    } else if (type === "removeSelf" || type === "removeBlock") {
      // DSL 的 removeBlock/removeSelf 可带 [x,y] 坐标（如 MT2 战士清门、MT4 小偷修路）；
      // 无 data 时才是移除自身。原实现无条件 emit this.key，忽略 data。
      this.$event.emit("removeBlock", data || this.key, next);
      return true;
    } else if (type === "talk") {
      // 对话是异步的：全部翻页读完后再继续事件链
      this.$event.emit("talk", data, next);
      return true;
    } else if (type === "playSound") {
      // 音效事件把文件名放在 name 字段，传整个事件对象让 handler 取用
      this.$event.emit("playSound", e);
      return next();
    }
    // 通用事件统一由这里推进：不把 next 传给 handler。setSaveByStr/getItems
    // 等 handler 收到 undefined 就不会自己调 next，避免了双重推进（对话重复、
    // 标志位被跳过）。异步续接只走上面的 battle/talk/removeBlock 专用分支。
    // handler 显式返回 false 仍可中止事件链。
    if (this.$event.emit(type, data) === false) {
      return false;
    }
    next();
    return true;
  },
  // 开门动画：animates 图集里每种门都有 4 帧（列 0→3，门逐渐收窄变透明）。
  // 第一帧与 terrains 里的静态门像素完全一致，切过去没有跳变。
  openDoor() {
    const animates = (this.$loader.getResource("sprites") || {}).animates || {};
    const info = animates[this.data.name];
    this.doorAnim = {
      start: Date.now(),
      sy: info ? info.sy : null
    };
    // 动画播完门才消失，期间门仍然实心（人物站在门前，不会踩进门格）
    this.doorTimer = setTimeout(() => {
      this.doorTimer = null;
      this.doorAnim = null;
      this.$event.emit("removeBlock", this.key);
    }, DOOR_FRAME_COUNT * DOOR_FRAME_MS);
  },
  // 撞门时的钥匙判定：有钥匙就开门（播动画），没钥匙弹提示。
  // 返回 true = 事件已受理（门会打开），false = 拒绝（没有钥匙）。
  tryOpenDoor() {
    const {
      name
    } = this.data;
    const key = name.slice(0, -4) + "Key";
    if (this.doorAnim) {
      // 开门动画进行中：不再重复扣钥匙，也不重复触发
      return false;
    }
    if (this.$state.save.items[key]) {
      this.$state.save.items[key]--;
      this.$sound.play("se", "door.mp3");
      this.openDoor();
      return true;
    }
    const i18n = ["黄色钥匙", "红色钥匙", "蓝色钥匙"];
    this.$event.emit("message", `你没有${i18n[KEY_DOORS.indexOf(name)]}`);
    return false;
  },
  onZhuangji() {
    if (!this.data) {
      return false;
    }
    const {
      type,
      enemy,
      name
    } = this.data;
    if (this.event) {
      return this.runEvent();
    }
    if (type === "enemys" || type === "boss") {
      // boss（魔龙/血影）与 monsters 一样必须走战斗链。原实现只认 enemys，
      // 玩家可直接踩过 MT24 的魔龙格，终局 Boss 形同虚设。
      this.event = [{
        type: "battle",
        data: this.data
      }, {
        type: "removeBlock",
        data: this.key
      }];
      // 战败过的怪物会在这里被拦截：必须把 false 传给 Floor，
      // 否则主角会踩上怪物格却没有进入战斗。
      return this.runEvent();
    } else if (type === "items") {
      // 道具定义放在图集数据里；save.items 只记录持有数量
      const item = this.$loader.getResource("sprites").items[name];
      if (!item) {
        return false;
      }
      const {
        type,
        property
      } = item;
      if (type === "normal" || type === "special") {
        this.event = [{
          type: "message",
          data: `获得${item.name}`
        }, {
          type: "getItem",
          data: name
        }, {
          type: "removeBlock",
          data: this.key
        }];
        this.runEvent();
      } else if (type === "update") {
        this.event = [{
          type: "setSaveByStr",
          data: property
        }, {
          type: "removeBlock",
          data: this.key
        }];
        // "propertyNames": {
        //   "hero": "勇士",
        //   "lv": "等级",
        //   "money": "金币",
        //   "hp": "生命",
        //   "atk": "攻击",
        //   "def": "防御",
        //   "exp": "经验"
        // }
        // const propertyNames = this.$state.config.propertyNames
        // const [name, property] = item.property;
        // let msg = `获得${item.name}`;
        // property.forEach((property) => {
        //   const [key, value] = property;
        //   let propertyName = key;
        //   if (name === "hero") {
        //     propertyName = propertyNames[key];
        //   } else if (name === "items") {
        //     propertyName = this.$state.items[key].name;
        //   } else if (key === "money") {
        //     propertyName = "金币";
        //   }
        //   msg += ` ${propertyName}${value > 0 ? "+" : "-"}${value}`;
        //   this.$event.emit('message', msg);
        // });
        this.runEvent();
        this.$sound.play("se", "item.mp3");
      }
      return true;
    } else if (type === "terrains") {
      // 黄/红/蓝门：撞门时先判钥匙。有钥匙就扣钥匙 + 播开门动画（门在动画
      // 播完后才消失，期间门仍然实心）；没钥匙弹提示，人物停在门前。
      if (KEY_DOORS.includes(name)) {
        return this.tryOpenDoor();
      }
    }
    return true;
  },
  onClick(e) {
    // 阻止冒泡到 Floor.onClickx 造成重复寻路
    e.cancelBubble = true;
    // 先走到图块所在格，落格后再触发事件（Floor.updateTween）
    const floor = this.$state.floorRef;
    if (floor && floor.interactBlock) {
      floor.interactBlock(this.props.x, this.props.y);
    } else {
      // 兜底：拿不到 Floor 时保持旧行为，直接触发
      this.onZhuangji();
    }
    return true;
  },
  render() {
    if (!this.value || this.$state.save.mapsDestroyTerrains?.[this.key]) {
      return null;
    }
    const {
      x,
      y
    } = this.props;
    const size = {
      height: 1,
      width: 1
    };
    const failedMonster = this.data?.image === "enemys" && isBattleFailed(this.$state, this.key);
    // 开门动画中：改画 animates 图集的门帧（列 0→3，门逐渐收窄变透明）。
    // 动画结束后 doorAnim 置空，门由 removeBlock 从地图上摘掉。
    let image = this.data.image;
    let sx = this.spriteFrames ? this.spriteFrames() : 0;
    let sy = this.data.sy;
    if (this.doorAnim) {
      const frame = Math.min(DOOR_FRAME_COUNT - 1, Math.floor((Date.now() - this.doorAnim.start) / DOOR_FRAME_MS));
      image = "animates";
      sx = frame;
      sy = this.doorAnim.sy != null ? this.doorAnim.sy : this.data.sy;
    }
    return this.$createElement("view", {
      position: {
        x,
        y
      },
      style: {
        width: 1,
        height: 1,
        x,
        y
      },
      onClick: this.onClick
    }, this.$createElement("view", {
      size: size,
      image: image,
      sposition: {
        sx,
        sy
      }
      // 战败过的怪物灰显，提示玩家它已不可再攻击
      ,
      style: {
        globalAlpha: failedMonster ? 0.45 : 1
      }
    }), this.enemy);
  }
};

var Hero = {
  render() {
    const {
      heroView,
      heroFrame = 0,
      save
    } = this.$state;
    const sy = save.position.sy || 0;
    return this.$createElement("view", {
      image: "Characters/hero.png",
      position: heroView || save.position,
      sposition: {
        sx: heroFrame,
        sy
      },
      size: {
        width: 1,
        height: 1
      }
    });
  }
};

const findPath = (start, dist, mapJSON) => {
  const {
    map,
    height,
    width
  } = mapJSON;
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
    if (x < 0 || y < 0 || x >= width || y >= height || map[y][x] || arrivedMap.has([x, y] + '') || x === start.x && y === start.y) {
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

// 每格行走补间默认时长（毫秒），可在设置面板里调整。逻辑坐标 save.position
// 始终是整数格，heroView 是渲染用的浮点坐标，补间期间两者分离，避免碰撞/存档读到半个格子。
const DEFAULT_STEP_MS = 140;

// smoothstep 缓动：起步和落格都慢一点，中段快，比线性插值更像走路
const easeStep = p => p * p * (3 - 2 * p);
var Floor = {
  name: "Floor",
  onCreate() {
    this.position = {
      x: 5,
      y: 0
    };
    this.mapContainerProps = {
      position: this.position,
      size: {
        width: 13,
        height: 13
      }
    };
    const {
      mapId
    } = this.$state;
    this.mapJSON = this.$loader.getResource("maps")[mapId];
    this.mapsDestroyTerrains = this.$state.save.mapsDestroyTerrains || (this.$state.save.mapsDestroyTerrains = {});
    this.mapTerrainsData = this.getMapTerrainsDataX();
    this.mapEventsData = this.getMapEventsDataX();

    // 换层后同步渲染坐标，清掉上一层的行走状态
    const pos = this.$state.save.position;
    this.$state.heroView = {
      x: pos.x,
      y: pos.y
    };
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
    const now = Date.now();
    if (now - (this.lastTipTime || 0) < 800) {
      return;
    }
    this.lastTipTime = now;
    this.$event.emit("message", msg);
  },
  getKey(mapId, x, y) {
    return getBlockKey(mapId, x, y);
  },
  destoryTerrains({
    props
  }) {
    const {
      position
    } = props;
    const {
      mapId
    } = this.$state;
    const {
      x,
      y
    } = position;
    const key = this.getKey(mapId, x, y);
    this.mapsDestroyTerrains[key] = true;
    this.mapTerrainsData[y][x] = null;
  },
  getMapTerrainsDataX() {
    const {
      mapId
    } = this.$state;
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
    const {
      mapId
    } = this.$state;
    return this.mapJSON.mapEvents.filter(item => !this.mapsDestroyTerrains[this.getKey(mapId, item.x, item.y)]).slice();
  },
  // 弹窗/对话打开时暂停一切移动
  modalOpen() {
    const s = this.$state;
    return !!(s.talking || s.showBattle || s.showShopList || s.shopId || s.showCompass || s.showEnemyInfo || s.showConfig || s.showSaveSlots || s.showLoadSlots || s.showAbout || s.showFloorInfo || s.showInventory);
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
    const {
      mapId
    } = this.$state;
    const map = this.mapTerrainsData.map((row, y) => row.map((v, x) => {
      if (v && this.mapsDestroyTerrains[this.getKey(mapId, x, y)]) {
        return null;
      }
      // NPC 这类实心块也当障碍：路线不该从 NPC 身上穿过去，
      // 否则走到一半撞上 NPC 会中断寻路并触发对话。
      // 终点格由 findPath 单独放行，所以点击 NPC 依然能走到它面前。
      if (this.solidBlockAt(x, y)) {
        return 1;
      }
      return v;
    }));
    return findPath({
      x: pos.x,
      y: pos.y
    }, {
      x: tx,
      y: ty
    }, {
      map,
      width: this.mapJSON.width,
      height: this.mapJSON.height
    }) || [];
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
      this.tip("无法到达那里");
      return;
    }
    if (path.length) {
      this.path = path;
      this.pollPath();
    }
  },
  // 作弊模式：右键直接把主角放到目标格，不寻路、不计步、不受墙阻挡。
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
      this.tip("无法到达那里");
      return;
    }
    // 记录落格后要触发的图块坐标；走到终点时由 updateTween 调用
    this.pendingInteract = {
      x,
      y,
      fromX: pos.x,
      fromY: pos.y,
      fromSy: pos.sy
    };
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
    const {
      fromX,
      fromY,
      fromSy,
      toX,
      toY,
      start
    } = this.tween;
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
      start: Date.now()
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
    if (this.tween) {
      return false;
    }
    // 永远只走一格，杜绝异常大跳（点击寻路的 step 本就是单格）
    dx = Math.sign(dx);
    dy = Math.sign(dy);
    const {
      save
    } = this.$state;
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
      this.tip("无法到达那里");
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
    const {
      type,
      name
    } = block.data || {};
    // 墙：不可进入，弹 tips
    if (type === "terrains" && /Wall$/.test(name || "")) {
      this.tip("前面是墙，无法通过");
      return false;
    }
    // 实心交互块（NPC / 需要钥匙的门）：撞上去人物不移动，停在当前格（相邻格），
    // 只触发该块自己的交互：
    // - NPC：触发对话，人物不会走到 NPC 身上
    // - 黄/红/蓝门：先判钥匙，有钥匙开门（播开门动画），没钥匙弹提示
    // 事件当场触发，不延后到落格 —— 人物根本没有落到那一格。
    if (isSolidBlock(block)) {
      this.pendingInteract = null;
      block.onZhuangji();
      return false;
    }
    // 其余门（钢门/特殊门等，无钥匙逻辑）：门前先触发事件，事件通过才走上去
    if (type === "terrains" && /Door$/.test(name || "")) {
      const opened = block.onZhuangji();
      if (opened === false) {
        return false; // 事件拒绝进入，onZhuangji 已弹 tips；主角停在门前
      }
      this.pendingInteract = null;
      return this.startStep(pos, tx, ty);
    }
    // 道具/敌人/楼梯：先走上去，落格后再触发事件。
    // 沿点击路径走到最终目标时沿用 interactBlock 记录的起点，便于事件拒绝后退回。
    const pending = this.pendingInteract;
    if (!(keepPending && pending && pending.x === tx && pending.y === ty)) {
      this.pendingInteract = {
        x: tx,
        y: ty,
        fromX: pos.x,
        fromY: pos.y,
        fromSy: pos.sy
      };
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
    return this.$createElement("view", _extends({}, this.mapContainerProps, {
      onClick: this.onClickx,
      onContextMenu: this.onContextMenu
    }), this.mapTerrainsData.map((row, y) => {
      return row.map((value, x) => {
        // key 必须含 mapId：diff 按 props.key 复用实例，换层时若只按 index
        // 复用，EventBlock.onCreate 不重跑，key/value 仍是上一层的，导致楼梯/图块失效
        return value ? this.$createElement(EventBlock, {
          key: this.getKey(this.$state.mapId, x, y),
          value: value,
          x: x,
          y: y
        }) : null;
      });
    }), this.mapEventsData.map(item => {
      return this.$createElement(EventBlock, _extends({
        key: this.getKey(this.$state.mapId, item.x, item.y)
      }, item));
    }), this.$createElement(Hero, null));
  }
};

var Window = {
  name: "window",
  onCreate() {
    this.wrapProps = {
      bgImage: "Background/ground.png",
      size: {
        width: this.$config.screen.width,
        height: this.$config.screen.height
      }
    };
  },
  render() {
    return this.$createElement("view", this.wrapProps, this.$createElement(BlueWall, null), this.$createElement(StatusBar, null), this.$createElement(OperationBar, null), this.$createElement(Floor, {
      key: this.$state.mapId
    }));
  }
};

var Modal = {
  onCreate() {
    const {
      width,
      height
    } = this.$config.screen;
    const props = this.props;
    this.wrapProps = {
      size: {
        width,
        height
      },
      bgColor: PANEL.overlay,
      onClick(e) {
        // 遮罩吞掉点击，不透传到下层地图/操作栏；点遮罩关闭弹窗
        e.cancelBubble = true;
        (props.onClose || props.onClick)?.();
      }
    };
    // 原先这里会在画布左上角画一个没有点击处理的装饰 X，压在 HUD 上且各弹窗
    // 都已有底部「返回」，统一去掉；hideClose 仅保留兼容旧调用。
  },
  render() {
    if (this.props.show) {
      return this.$createElement("view", this.wrapProps, this.children);
    }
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

const toggleShowEnemyInfo = "toggleShowEnemyInfo";
const toggleShowCompass = "toggleShowCompass";
const toggleShowShopList = "toggleShowShopList";
const toggleShowConfig = "toggleShowConfig";
const toggleShowAbout = "toggleShowAbout";
const toggleShowFloorInfo = "toggleShowFloorInfo";
const toggleShowInventory = "toggleShowInventory";
var motaEvent = {
  [toggleShowEnemyInfo](data, {
    $state
  }) {
    $state.showEnemyInfo = !$state.showEnemyInfo;
  },
  [toggleShowCompass](data, {
    $state
  }) {
    $state.showCompass = !$state.showCompass;
  },
  [toggleShowConfig](data, {
    $state
  }) {
    $state.showConfig = !$state.showConfig;
  },
  [toggleShowShopList](data, {
    $state
  }) {
    $state.showShopList = !$state.showShopList;
  },
  [toggleShowAbout](data, {
    $state
  }) {
    $state.showAbout = !$state.showAbout;
  },
  [toggleShowFloorInfo](data, {
    $state
  }) {
    $state.showFloorInfo = !$state.showFloorInfo;
  },
  [toggleShowInventory](data, {
    $state
  }) {
    $state.showInventory = !$state.showInventory;
  }
};

const getMapId = data => typeof data === "string" ? data : data && (data.mapId || data.map);

// 存档里的声音开关在开局/读档后同步到 Audio 控制器
const applySoundSettings = ($sound, settings) => {
  if (!$sound || !settings) {
    return;
  }
  $sound.setEnabled("bgm", settings.bgm !== false);
  $sound.setEnabled("se", settings.se !== false);
};

// 打开存档弹窗之前同步抓一张当前游戏画面的缩略图。
// 若等弹窗渲染后再抓，截到的会是覆盖着半透明遮罩的画面。
const captureShot = ($render, $config) => {
  try {
    if (!$render || !$render.canvas) {
      return null;
    }
    const ratio = $config && $config.screen && $config.screen.pixelRatio || 32;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(8 * ratio);
    canvas.height = Math.round(4.5 * ratio);
    canvas.getContext("2d").drawImage($render.canvas, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.65);
  } catch (error) {
    return null;
  }
};

// 读档共用：用模板补齐旧存档缺失字段，并把声音开关同步到音频控制器。
const applyStoredSave = ($state, $config, $sound, stored) => {
  $state.save = Object.assign(clone($config.save), stored);
  $state.save.settings = Object.assign({}, $config.save.settings, $state.save.settings);
  $state.save.stats = Object.assign({}, $config.save.stats, $state.save.stats);
  if (!$state.save.stats.startedAt) {
    $state.save.stats.startedAt = Date.now();
  }
  applySoundSettings($sound, $state.save.settings);
};
const startGame = "startGame";
const endGame = "endGame";
const loadGame = "loadGame";
const saveGame = "saveGame";
const gotoMap = "gotoMap";
const gotoTitle = "gotoTitle";
const openShop = "openShop";
const closeShop = "closeShop";
const saveToSlot = "saveToSlot";
const loadFromSlot = "loadFromSlot";
const clearSaveSlot = "clearSaveSlot";
const toggleSaveSlots = "toggleSaveSlots";
const toggleLoadSlots = "toggleLoadSlots";
const loadMap = "loadMap";
const setSave = "setSave";
const checkSave = "checkSave";
const setSaveByStr = "setSaveByStr";
const checkSaveByStr = "checkSaveByStr";
const removeBlock = "removeBlock";
const removeMapBlock = "removeMapBlock";
const battle = "battle";
const enemy = "enemy";
const closeBattle = "closeBattle";
const enemyName = enemy => enemy && (enemy.cnName || enemy.name) || "这只怪物";

// 战斗入口共用流程：战败怪物拦截 → 打不过则提示并拒绝进入 → 快速战斗直接结算。
// 返回 false 时 EventBlock 会让主角停在原地，事件链不再往下走。
const startBattle = (emit, enemy, {
  $state
}, next) => {
  const blockKey = $state.battleBlockKey;
  if (isBattleFailed($state, blockKey)) {
    emit("message", `「${enemyName(enemy)}」曾让你战败，无法再次攻击`);
    return false;
  }
  const predict = predictBattle($state.save.hero, enemy);
  if (!predict.canWin) {
    const reason = predict.heroHit <= 0 ? "攻击不足以破防" : `预计损失 ${predict.damage} 点生命，你只有 ${$state.save.hero.hp} 点`;
    emit("message", `「${enemyName(enemy)}」打不过：${reason}`);
    return false;
  }
  if ($state.save.settings && $state.save.settings.quickBattle) {
    // 快速战斗不弹面板，结算后直接续接后续事件（如 removeBlock 清掉怪物格）。
    const result = settleBattle($state, enemy, blockKey);
    if (result.win) {
      // 记击杀：普通怪靠 removeBlock 把自身格摘掉，但守门怪的事件链只移除别的格
      // （开门），自身格仍在地图上。洞察图鉴据此判定「已死亡」。
      markBattleKilled($state, blockKey, enemyName(enemy));
      // 守门怪（冥队长/红王/白王…）的 DSL 事件链只清理门与铁框，不移除自身；
      // 这里统一在胜利后摘掉怪物所在格。普通怪的链里本就有 removeBlock(自身)，
      // markDestroyed 幂等，重复执行无害。
      if (blockKey) {
        emit("removeBlock", blockKey);
      }
    }
    $state.battleBlockKey = null;
    $state.battleCallback = null;
    $state.enemy = null;
    emit("message", `快速战斗：击败${enemyName(enemy)}，获得${result.money}金币、${result.exp}经验`);
    next && next();
    return true;
  }
  $state.enemy = enemy;
  $state.battleCallback = next;
  $state.showBattle = true;
  return true;
};
var commonEvent = {
  [startGame](data, {
    $state,
    $config,
    $sound
  }) {
    $state.save = clone($config.save);
    $state.save.stats.startedAt = Date.now();
    applySoundSettings($sound, $state.save.settings);
    this.emit("gotoMap", $state.save.mapId);
  },
  [endGame]() {
    window.close();
  },
  [loadGame](data, {
    $state,
    $config,
    $sound
  }) {
    // 「继续」优先读最近存档镜像；镜像缺失时回退到最近写入的槽位，
    // 保证标题页判定「有存档」后点继续一定能载入。
    const slot = latestSlot();
    const stored = loadGame$1() || slot && slot.save;
    if (!stored) {
      this.emit("message", "没有找到存档");
      return;
    }
    applyStoredSave($state, $config, $sound, stored);
    this.emit("gotoMap", $state.save.mapId);
    this.emit("message", "到" + $state.save.mapId + "成功");
  },
  [saveGame](data, {
    $state
  }) {
    saveGame$1($state.save);
    this.emit("message", "存档成功");
  },
  // 存档/读档弹窗：开存档前先截当前画面，避免截到弹窗遮罩。
  [toggleSaveSlots](data, {
    $state,
    $render,
    $config
  }) {
    $state.showSaveSlots = !$state.showSaveSlots;
    $state.showLoadSlots = false;
    if ($state.showSaveSlots) {
      $state.saveShot = captureShot($render, $config);
    }
  },
  [toggleLoadSlots](data, {
    $state
  }) {
    $state.showLoadSlots = !$state.showLoadSlots;
    $state.showSaveSlots = false;
  },
  [saveToSlot](index, {
    $state
  }) {
    if (!Number.isInteger(index) || index < 0 || index >= SLOT_COUNT) {
      return;
    }
    try {
      saveSlot(index, $state.save, $state.saveShot);
      // 同步「继续」用的最近存档，标题页行为不变
      saveGame$1($state.save);
      $state.showSaveSlots = false;
      this.emit("message", `已存入存档位 ${index + 1}`);
    } catch (error) {
      this.emit("message", "存档失败，存储空间可能已满");
    }
  },
  [loadFromSlot](index, {
    $state,
    $config,
    $sound
  }) {
    if (!Number.isInteger(index) || index < 0 || index >= SLOT_COUNT) {
      return;
    }
    const slot = loadSlot(index);
    if (!slot || !slot.save) {
      this.emit("message", `存档位 ${index + 1} 是空的`);
      return;
    }
    applyStoredSave($state, $config, $sound, slot.save);
    $state.showLoadSlots = false;
    this.emit("gotoMap", $state.save.mapId);
    this.emit("message", `已读取存档位 ${index + 1}`);
  },
  [clearSaveSlot](index, {
    $state
  }) {
    if (!Number.isInteger(index) || index < 0 || index >= SLOT_COUNT) {
      return;
    }
    try {
      clearSlot(index);
      this.emit("message", `已清除存档位 ${index + 1}`);
    } catch (error) {
      this.emit("message", "清除存档失败");
    }
  },
  [gotoMap](data, {
    $state,
    $loader,
    $sound
  }) {
    const mapId = getMapId(data);
    if (!mapId) {
      return;
    }
    // 换层先停掉上一层残留的 BGM/音效，避免新旧声音叠加。
    // 放在这里统一处理，而不是依赖各场景 onDestroy 里各自 pause：
    // Sound 的 canplay 回调异步触发，组件销毁时的 pause 可能被随后回调覆盖。
    $sound && $sound.stopAll();
    const position = data && typeof data === "object" && data.position;
    return $loader.loadMap(mapId).then(map => {
      $state.map = map;
      // 同步存档层号：否则存档永远停留在初始 MT1，读档会回错层
      $state.save.mapId = mapId;
      // 同步换层，不再先置 null 再 setTimeout：过渡帧里 EventBlock 曾按旧 mapId
      // 注册到 blockRegistry，残留的错位块会让点按交互指向上一层。
      // 用递增 epoch 配合 <Window key> 强制重建，同层重进也能刷新场景。
      $state.mapEpoch = ($state.mapEpoch || 0) + 1;
      $state.mapId = mapId;
      // 旧层注册的图块一并清空，避免按旧 key 摸到上一层的块
      $state.blockRegistry = Object.create(null);
      const stats = $state.save.stats;
      if (stats && Array.isArray(stats.visited) && !stats.visited.includes(mapId)) {
        stats.visited.push(mapId);
      }
      // BGM 统一由换层入口管理：上面 stopAll 停掉旧声，这里播目标层的 BGM。
      // 不再由 Floor/ScrollText 各自播放，避免组件复用导致漏播或旧声复活。
      if (map && map.bgm && $sound) {
        $sound.play("bgm", map.bgm);
      }
      if (position) {
        Object.assign($state.save.position, position);
      }
    }).catch(() => {
      // Loader 已经打印了具体错误；这里给玩家一个可见反馈，
      // 并消化 Promise 避免 unhandled rejection 把控制台刷红。
      this.emit("message", "地图加载失败，请稍后重试");
    });
  },
  [gotoTitle](data, {
    $state,
    $sound
  }) {
    $sound && $sound.stopAll();
    $state.mapId = null;
    $state.battleBlockKey = null;
    // 回到标题必须清空所有弹窗：不同来源触发 gotoTitle（关于弹窗的返回标题、
    // 通关回标题等）如果各自清理，很容易漏掉某个面板，让弹窗残留在标题页上。
    $state.showAbout = false;
    $state.showConfig = false;
    $state.showEnemyInfo = false;
    $state.showCompass = false;
    $state.showShopList = false;
    $state.showSaveSlots = false;
    $state.showLoadSlots = false;
    $state.showInventory = false;
    $state.showFloorInfo = false;
    $state.shopId = null;
    $state.showBattle = false;
  },
  [openShop](shopId, {
    $state,
    $loader
  }) {
    return $loader.loadShop(shopId).then(() => {
      $state.shopId = shopId;
    });
  },
  [closeShop](data, {
    $state
  }) {
    $state.shopId = null;
  },
  // 地图事件 DSL 用到的处理器
  [loadMap](data, mixin, next) {
    return this.emit("gotoMap", data, next);
  },
  [setSave](data, {
    $state
  }, next) {
    setSave$1($state, data);
    next && next();
  },
  [checkSave](data, {
    $state
  }) {
    return checkSave$1($state, data);
  },
  [setSaveByStr](data, {
    $state
  }, next) {
    setSaveByStr$1($state, data);
    next && next();
  },
  [checkSaveByStr](data, {
    $state
  }) {
    return checkSaveByStr$1($state, data);
  },
  // 按地图坐标移除地形/事件，存档后仍然生效。
  // 地图 DSL 里的 removeBlock data 是 [x,y] 数组（如 MT2 战士守门），
  // 而 EventBlock 内建事件传的是 "mapId,x,y" 字符串，两种都要兼容。
  [removeBlock](key, {
    $state
  }, next) {
    const realKey = Array.isArray(key) ? getBlockKey($state.mapId || $state.save.mapId, key[0], key[1]) : key;
    markDestroyed($state, realKey, next);
  },
  // 地图 DSL 的 enemy 事件：data 是敌人 id 字符串（如 "yellowKnight"），
  // 需从图集取完整敌人数据再走 battle，并接上后续事件链（如守门战士清掉两扇门）。
  [enemy](data, {
    $state,
    $loader
  }, next) {
    const enemies = $loader.getResource("sprites").enemys;
    const enemyData = typeof data === "string" ? enemies[data] : data;
    if (!enemyData) {
      next && next();
      return;
    }
    return startBattle(this.emit.bind(this), clone(enemyData), {
      $state
    }, next);
  },
  // DSL：移除另一张地图上的图块，如 MT4 小偷剧情开 MT2 的门 / 修 MT18 的路
  [removeMapBlock](data, {
    $state
  }, next) {
    if (!data || !data.mapId || !data.position) {
      next && next();
      return;
    }
    markDestroyed($state, getBlockKey(data.mapId, data.position.x, data.position.y), next);
  },
  // 战斗：enemy 是地图上的敌人数据，next 是战斗结束后的回调
  [battle](enemy, {
    $state
  }, next) {
    return startBattle(this.emit.bind(this), enemy, {
      $state
    }, next);
  },
  [closeBattle](data, {
    $state
  }) {
    $state.showBattle = false;
    $state.enemy = null;
    $state.battleCallback = null;
    $state.battleBlockKey = null;
  }
};

const WIDTH$5 = 11;
const HEIGHT$4 = 9.3;
var ShopList = {
  onCreate() {
    // render 每帧都可能触发 ensureShopData，用它记录正在加载的商店避免重复请求。
    this.pendingShopIds = new Set();
  },
  // 商店 JSON 是 openShop 时按需单个加载的，首次打开列表可能一个都没加载。
  // 这里补齐所有商店数据；引擎每帧重渲染，数据到位后自动从 id 切换成中文名。
  ensureShopData() {
    const shops = this.$loader.getResource("shops");
    (this.$state.save.shops || []).forEach(shopId => {
      if (shops[shopId] || this.pendingShopIds.has(shopId)) {
        return;
      }
      this.pendingShopIds.add(shopId);
      this.$loader.loadShop(shopId).then(() => {
        this.pendingShopIds.delete(shopId);
      });
    });
  },
  shopName(shopId) {
    const shops = this.$loader.getResource("shops");
    return shops[shopId] && shops[shopId].title || shopId;
  },
  onClick(e) {
    // 阻断冒泡，否则会继续命中 Modal 遮罩的 onClose，把刚打开的商店列表又切回来
    e.cancelBubble = true;
    // 用 shopId 打开对应商店，不再依赖显示文本（显示文本已改成中文名）。
    const {
      shopId
    } = e.props;
    this.$event.emit(toggleShowShopList);
    this.$event.emit(openShop, shopId);
  },
  onClose(e) {
    e.cancelBubble = true;
    this.$event.emit(toggleShowShopList);
  },
  renderSection(y, title) {
    return this.$createElement("view", {
      position: {
        x: 0.5,
        y
      },
      size: {
        width: WIDTH$5 - 1,
        height: 0.5
      },
      bgColor: PANEL.header
    }, this.$createElement("view", {
      text: title,
      position: {
        x: 0.25,
        y: 0
      },
      size: {
        width: WIDTH$5 - 1.5,
        height: 0.5
      },
      style: {
        font: SECTION_FONT,
        textAlign: "left",
        fillStyle: PANEL.gold
      }
    }));
  },
  render() {
    this.ensureShopData();
    return this.$createElement("view", {
      position: {
        x: this.$config.screen.width / 2,
        y: this.$config.screen.height / 2
      },
      size: {
        width: WIDTH$5,
        height: HEIGHT$4
      },
      align: "center",
      verticalAlign: "middle",
      bgColor: PANEL.panel,
      border: PANEL_BORDER
    }, this.$createElement("view", {
      position: {
        x: 0,
        y: 0
      },
      size: {
        width: WIDTH$5,
        height: 0.95
      },
      bgColor: PANEL.header
    }, this.$createElement("view", {
      text: "\u9009\u62E9\u5546\u5E97",
      position: {
        x: 0,
        y: 0
      },
      size: {
        width: WIDTH$5,
        height: 0.95
      },
      style: {
        font: TITLE_FONT,
        fillStyle: PANEL.gold
      }
    })), this.$createElement("view", {
      position: {
        x: 0,
        y: 0.95
      },
      size: {
        width: WIDTH$5,
        height: 0.04
      },
      bgColor: PANEL.divider
    }), this.renderSection(1.12, "可进入的商店"), this.$createElement(Column, {
      position: {
        x: 1.5,
        y: 1.85
      },
      render: this.$state.save.shops.map((shopId, index) => this.$createElement("view", {
        text: this.shopName(shopId),
        shopId: shopId,
        size: {
          height: 0.72,
          width: 8
        },
        style: {
          textAlign: "center",
          textBaseline: "middle",
          font: BUTTON_FONT,
          fillStyle: PANEL.gold
        },
        bgColor: index % 2 ? PANEL.stripe : undefined,
        border: BUTTON_BORDER,
        onClick: this.onClick
      }))
    }), this.$createElement("view", {
      text: "\u8FD4 \u56DE",
      position: {
        x: (WIDTH$5 - 4) / 2,
        y: HEIGHT$4 - 1.1
      },
      size: {
        width: 4,
        height: 0.8
      },
      bgColor: PANEL.header,
      border: BUTTON_BORDER,
      style: {
        font: BUTTON_FONT,
        fillStyle: PANEL.text
      },
      onClick: this.onClose
    }));
  }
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

// 地图 JSON 按需加载，弹窗刚打开时可能还没拿到全部 name。
// 这里给出与 JSON 一致的中文兜底，避免先闪一屏 MT0/MT1 这样的英文 id。
// 楼层名统一走 floorName 工具（23 层支线用「炎 / 心」）。
function fallbackName(id) {
  return fallbackFloorName(id);
}

// 楼层列表类弹窗（罗盘）的唯一差异只有标题、宽度、网格偏移和关闭事件，
// 统一由此工厂生成，避免多份副本各自漂移。
function createFloorListModal({
  title,
  width,
  height = 11,
  gridWidth = width - 1,
  gridHeight = height,
  gridY = 1.8,
  columns = 3,
  itemWidth = 3,
  itemHeight = 0.7,
  gap = 0.15,
  itemFont = LIST_FONT,
  toggleEvent
}) {
  const stepX = itemWidth + gap;
  const stepY = itemHeight + gap;
  const rowWidth = columns * itemWidth + (columns - 1) * gap;
  const startX = (gridWidth - rowWidth) / 2;
  return {
    onCreate() {
      this.floorNames = Object.create(null);
      this.pendingFloors = new Set();
    },
    // 地图 JSON 按需加载；这里只补 name，不走 gotoMap，避免切层/播 BGM。
    // render 每帧都会调用，pendingFloors 防止同一层重复 fetch。
    ensureFloorNames() {
      const maps = this.$loader.getResource("maps") || {};
      (this.$state.save.floors || []).forEach(id => {
        if (maps[id]) {
          this.floorNames[id] = getFloorName(id, maps[id]);
          return;
        }
        if (this.floorNames[id] || this.pendingFloors.has(id)) return;
        this.pendingFloors.add(id);
        this.$loader.loadMapMeta(id).then(map => {
          this.floorNames[id] = getFloorName(id, map);
        }).catch(() => {
          this.floorNames[id] = fallbackName(id);
        }).finally(() => {
          this.pendingFloors.delete(id);
        });
      });
    },
    onClick(e) {
      // 阻断冒泡，否则点击会命中下层操作栏按钮（如「读档」），把刚切好的层覆盖掉
      e.cancelBubble = true;
      const {
        mapId
      } = e.props || {};
      if (!mapId) {
        return;
      }
      this.$event.emit(toggleEvent);
      this.$event.emit("gotoMap", {
        mapId
      });
    },
    onClose(e) {
      e.cancelBubble = true;
      this.$event.emit(toggleEvent);
    },
    renderSection(y, text) {
      return this.$createElement("view", {
        position: {
          x: 0.5,
          y
        },
        size: {
          width: width - 1,
          height: 0.5
        },
        bgColor: PANEL.header
      }, this.$createElement("view", {
        text: text,
        position: {
          x: 0.25,
          y: 0
        },
        size: {
          width: width - 1.5,
          height: 0.5
        },
        style: {
          font: SECTION_FONT,
          textAlign: "left",
          fillStyle: PANEL.gold
        }
      }));
    },
    render() {
      this.ensureFloorNames();
      const maps = this.$loader.getResource("maps") || {};
      const label = id => this.floorNames[id] || getFloorName(id, maps[id]);
      const current = this.$state.mapId;
      return this.$createElement("view", {
        align: "center",
        verticalAlign: "middle",
        position: {
          x: this.$config.screen.width / 2,
          y: this.$config.screen.height / 2
        },
        size: {
          width,
          height
        },
        bgColor: PANEL.panel,
        border: PANEL_BORDER
      }, this.$createElement("view", {
        position: {
          x: 0,
          y: 0
        },
        size: {
          width,
          height: 0.95
        },
        bgColor: PANEL.header
      }, this.$createElement("view", {
        text: title,
        position: {
          x: 0,
          y: 0
        },
        size: {
          width,
          height: 0.95
        },
        style: {
          font: TITLE_FONT,
          fillStyle: PANEL.gold
        }
      })), this.$createElement("view", {
        position: {
          x: 0,
          y: 0.95
        },
        size: {
          width,
          height: 0.04
        },
        bgColor: PANEL.divider
      }), this.renderSection(1.12, "全部楼层"), this.$createElement(Grid, {
        align: "center",
        position: {
          x: width / 2,
          y: gridY
        },
        size: gridHeight ? {
          width: gridWidth,
          height: gridHeight
        } : {
          width: gridWidth
        },
        columns: columns,
        data: this.$state.save.floors,
        render: (item, {
          rowIndex,
          columnIndex
        }) => {
          const active = item === current;
          return this.$createElement("view", {
            text: label(item),
            mapId: item,
            position: {
              x: startX + rowIndex * stepX,
              y: columnIndex * stepY
            },
            size: {
              height: itemHeight,
              width: itemWidth
            },
            bgColor: active ? PANEL.goldBg : PANEL.offBg,
            border: active ? ACTIVE_BORDER : BUTTON_BORDER,
            style: {
              font: itemFont,
              fillStyle: active ? PANEL.gold : PANEL.text
            },
            onClick: this.onClick
          });
        }
      }), this.$createElement("view", {
        text: "\u8FD4 \u56DE",
        position: {
          x: (width - 4) / 2,
          y: height - 1.35
        },
        size: {
          width: 4,
          height: 0.8
        },
        bgColor: PANEL.header,
        border: BUTTON_BORDER,
        style: {
          font: BUTTON_FONT,
          fillStyle: PANEL.text
        },
        onClick: this.onClose
      }));
    }
  };
}

var Compass = createFloorListModal({
  title: "选择楼层",
  width: 11,
  gridWidth: 11,
  gridHeight: null,
  gridY: 1.8,
  columns: 3,
  itemWidth: 3,
  itemHeight: 0.7,
  gap: 0.15,
  toggleEvent: "toggleShowCompass"
});

const width = 11;
const height = 9.2;
// 选项框宽度：需容纳最长选项文字（如「购买1把黄钥匙(10)」）。
const optionWidth = 7;

// 六个商店（3楼/11楼商店、5楼/13楼老人、钥匙买卖）共用这一个组件：
// 只按 $state.shopId 读取对应 JSON，不按 shopId 复制弹窗。
var Shop = {
  onCreate() {
    this.pendingShopLoads = new Set();
    this.ensureShop();
  },
  onUpdate(props, prevProps) {
    if (props.shopId !== prevProps.shopId) {
      this.ensureShop();
    }
  },
  ensureShop() {
    // 优先用 props（由 onUpdate 驱动），兼容旧调用直接读 $state.shopId
    const shopId = this.props.shopId || this.$state.shopId;
    if (!shopId) {
      return;
    }
    if (this.shopId === shopId && this.shopJSON) {
      return;
    }
    this.shopId = shopId;
    this.shopJSON = this.$loader.getResource("shops")[shopId];
    if (!this.shopJSON) {
      // 正常入口 openShop 会先 loadShop；这里兜底按需加载，
      // 让同一个组件也能直接切换 shopId 而不显示空白。
      if (!this.pendingShopLoads.has(shopId)) {
        this.pendingShopLoads.add(shopId);
        this.$loader.loadShop(shopId).then(() => {
          this.pendingShopLoads.delete(shopId);
          if (this.shopId === shopId) {
            this.ensureShop();
          }
        }).catch(() => this.pendingShopLoads.delete(shopId));
      }
      return;
    }
    if (!this.$state.save.shops.includes(shopId)) {
      this.$state.save.shops.push(shopId);
    }
    this.textArr = this.shopJSON.text.split(/\n/);
  },
  onConfirm(option, index) {
    const {
      need,
      effect
    } = option;
    if (need) {
      if (this.$event.emit("checkSaveByStr", need)) {
        this.$event.emit("setSaveByStr", need);
        this.$event.emit("setSaveByStr", effect);
        // 购买后保持弹窗打开，方便用户连续兑换；数值变化同步显示在左侧状态栏。
        this.$event.emit("message", "兑换成功！");
      } else {
        this.$event.emit("message", "条件不足，无法兑换");
      }
      return;
    }
    // 没有消耗条件的选项只可能是旧数据里的「离开」，走统一关闭入口。
    this.$event.emit("closeShop");
  },
  // 退出按钮：走 closeShop handler 统一清理 shopId，不直接改 $state
  onExit(e) {
    if (e) {
      e.cancelBubble = true;
    }
    this.$event.emit("closeShop");
  },
  renderSection(y, title) {
    return this.$createElement("view", {
      position: {
        x: 0.5,
        y
      },
      size: {
        width: width - 1,
        height: 0.5
      },
      bgColor: PANEL.header
    }, this.$createElement("view", {
      text: title,
      position: {
        x: 0.25,
        y: 0
      },
      size: {
        width: width - 1.5,
        height: 0.5
      },
      style: {
        font: SECTION_FONT,
        textAlign: "left",
        fillStyle: PANEL.gold
      }
    }));
  },
  renderText() {
    const lines = this.textArr.map((text, index) => this.$createElement("view", {
      position: {
        y: index * 0.55
      },
      size: {
        width: width - 2,
        height: 0.55
      },
      text: text,
      style: {
        font: BUTTON_FONT,
        textAlign: "left",
        fillStyle: PANEL.text
      }
    }));
    lines.push(this.$createElement("view", {
      position: {
        y: this.textArr.length * 0.55 + 0.25
      },
      size: {
        width: width - 2,
        height: 0.5
      },
      text: "\u53EF\u8FDE\u7EED\u5151\u6362\uFF0C\u70B9\u9000\u51FA\u79BB\u5F00",
      style: {
        font: SMALL_FONT,
        textAlign: "left",
        fillStyle: PANEL.muted
      }
    }));
    return lines;
  },
  render() {
    // shopId 变化由 onUpdate 统一处理，render 不再做副作用轮询
    if (!this.shopJSON) {
      return null;
    }
    return this.$createElement("view", {
      position: {
        x: this.$config.screen.width / 2,
        y: this.$config.screen.height / 2
      },
      size: {
        width,
        height
      },
      align: "center",
      verticalAlign: "middle",
      bgColor: PANEL.panel,
      border: PANEL_BORDER
    }, this.$createElement("view", {
      position: {
        x: 0,
        y: 0
      },
      size: {
        width,
        height: 0.95
      },
      bgColor: PANEL.header
    }, this.$createElement("view", {
      text: this.shopJSON.title,
      position: {
        x: 0,
        y: 0
      },
      size: {
        width,
        height: 0.95
      },
      style: {
        font: TITLE_FONT,
        fillStyle: PANEL.gold
      }
    })), this.$createElement("view", {
      position: {
        x: 0,
        y: 0.95
      },
      size: {
        width,
        height: 0.04
      },
      bgColor: PANEL.divider
    }), this.renderSection(1.12, "老板的话"), this.$createElement("view", {
      position: {
        x: 1,
        y: 1.8
      }
    }, this.renderText()), this.renderSection(4.25, "可 兑 换"), this.$createElement(Select, {
      position: {
        x: (width - optionWidth) / 2,
        y: 4.9
      },
      optionSize: {
        width: optionWidth,
        height: 0.85,
        font: BUTTON_FONT,
        border: BUTTON_BORDER,
        gap: 0.15
      },
      options: this.shopJSON.choices,
      onConfirm: this.onConfirm
    }), this.$createElement("view", {
      text: "\u8FD4 \u56DE",
      position: {
        x: (width - 4) / 2,
        y: 8
      },
      size: {
        width: 4,
        height: 0.8
      },
      bgColor: PANEL.header,
      border: BUTTON_BORDER,
      style: {
        font: BUTTON_FONT,
        fillStyle: PANEL.text
      },
      onClick: this.onExit
    }));
  }
};

const WIDTH$4 = 11;
const HEIGHT$3 = 11;
var Battle = {
  onCreate() {
    this.enemy = clone(this.$state.enemy);
    this.callback = this.$state.battleCallback || null;
    this.turn = false;
    this.tick = 0;
    this.battleMsg = null;

    // 11×11 方形面板，在 23×13 的屏幕上水平、垂直都居中
    const {
      width,
      height
    } = this.$config.screen;
    this.styles = {
      battle: {
        x: (width - WIDTH$4) / 2,
        y: (height - HEIGHT$3) / 2,
        width: WIDTH$4,
        height: HEIGHT$3
      }
    };

    // 人物抽帧：怪物图集每行有 maxTick 列（怪物为 2），勇士图集 4 列，
    // sy 朝向与地图一致：0=下 1=左 2=右 3=上。战斗里勇士改为正面朝下（sy=0），
    // 和正面朝前的怪物对视更自然。createLoop 由每帧 render 推进 sx 切帧，
    // 所以战斗过程中两人会持续走动，而不是停在固定帧。
    const enemyTicks = Math.max(2, this.enemy && this.enemy.maxTick || 2);
    this.enemyFrames = this.createLoop(0, enemyTicks - 1, 1, 8);
    this.heroFrames = this.createLoop(0, 3, 1, 8);
    this.proprety = [{
      text: '名称',
      key: 'name'
    }, {
      text: '生命',
      key: 'hp'
    }, {
      text: '攻击',
      key: 'atk'
    }, {
      text: '防御',
      key: 'def'
    }];
  },
  onClick() {
    if (this.battleMsg) {
      const callback = this.callback;
      // closeBattle 会清空 battleBlockKey，先存下当前怪物所在格再关窗。
      const blockKey = this.$state.battleBlockKey;
      const enemyName = this.enemy && (this.enemy.cnName || this.enemy.name);
      this.$event.emit('closeBattle');
      if (this.lose) {
        // 战败：记录这只怪，之后禁止再次攻击；血量兜底回到 1 避免负数卡死
        markBattleFailed(this.$state, blockKey, enemyName);
        this.$state.save.hero.hp = Math.max(1, this.$state.save.hero.hp);
        this.$event.emit('message', '战斗失败，你被送回了序章');
        this.$event.emit('gotoMap', {
          mapId: 'MT0',
          position: {
            x: 6,
            y: 10
          }
        });
      } else if (this.stalemate) {
        // 僵局：双方都破不了防，伤害恒为 0。允许撤退，敌人保留、事件链不推进
        this.$event.emit('message', '攻击不足，已撤退');
      } else {
        // 胜利：记击杀，供洞察图鉴判定「已死亡」；同时摘掉怪物自身格——
        // 守门怪（冥队长等）的事件链只清理门/铁框，不移除自身，不补这一步
        // 击杀后怪物会残留在地图上。普通怪的链里本就有 removeBlock(自身)，
        // markDestroyed 幂等，重复执行无害。
        markBattleKilled(this.$state, blockKey, enemyName);
        if (blockKey) {
          this.$event.emit('removeBlock', blockKey);
        }
        callback && callback();
      }
    }
    return true;
  },
  // 战斗结果页的「返回」按钮：阻断冒泡，避免根节点的 onClick 再结算一次
  onReturn(e) {
    e.cancelBubble = true;
    this.onClick();
  },
  calc() {
    const enemy = this.enemy;
    if (!enemy || this.lose || this.battleMsg) {
      return;
    }
    const save = this.$state.save;
    const hero = save.hero;
    const tick = 3;
    // 僵局检测：双方攻击都不足以破防时，原逻辑 tick 会无限空转、battleMsg 永不出现，
    // 玩家无法结束战斗。改为直接给出撤退提示，点击后退出且不推进事件链。
    if (hero.atk - enemy.def <= 0 && enemy.atk - hero.def <= 0) {
      this.stalemate = true;
      this.battleMsg = '攻击不足以破防，点击撤退';
      return;
    }
    if (enemy.hp > 0) {
      this.tick++;
      if (this.tick === tick) {
        if (this.turn) {
          const atk = enemy.atk - hero.def;
          if (atk > 0) {
            hero.hp -= atk;
          }
          if (hero.hp <= 0) {
            hero.hp = 0;
            this.lose = true;
            this.battleMsg = '战斗失败';
            this.turn = !this.turn;
            this.tick = 0;
            return;
          }
        } else {
          const atk = hero.atk - enemy.def;
          if (atk > 0) {
            enemy.hp -= atk;
          }
          if (enemy.hp <= 0) {
            enemy.hp = 0;
            const {
              exp,
              money
            } = enemy;
            hero.exp += exp;
            save.money += money;
            if (save.stats) {
              save.stats.kills = (save.stats.kills || 0) + 1;
            }
            this.battleMsg = `战斗胜利，获得${money}金币，${exp}经验`;
          }
        }
        this.turn = !this.turn;
        this.tick = 0;
      }
    }
  },
  renderProperty(data, align) {
    return this.proprety.map((item, index) => {
      const value = item.key === 'name' ? data.cnName || data.name || '勇士' : data[item.key];
      return this.$createElement("view", {
        position: {
          y: index * 0.58
        },
        size: {
          width: 4.3,
          height: 0.58
        },
        key: item.key
      }, this.$createElement("view", {
        text: item.text,
        position: {
          x: 0
        },
        size: {
          width: 1.8,
          height: 0.58
        },
        style: {
          font: SECTION_FONT,
          textAlign: 'left',
          fillStyle: PANEL.muted
        }
      }), this.$createElement("view", {
        text: value,
        position: {
          x: 1.8
        },
        size: {
          width: 2.5,
          height: 0.58
        },
        style: {
          font: LIST_FONT,
          textAlign: align,
          fillStyle: PANEL.gold
        }
      }));
    });
  },
  render() {
    this.calc();
    const enemy = this.enemy;
    if (!enemy) {
      return null;
    }
    const hero = this.$state.save.hero;
    const s = this.styles.battle;
    return this.$createElement("view", {
      // 与其他弹窗统一：深色卡片 + 金色标题栏，不再是纯黑白框
      bgColor: PANEL.panel,
      position: {
        x: s.x,
        y: s.y
      },
      size: {
        width: s.width,
        height: s.height
      },
      border: PANEL_BORDER,
      style: {
        font: BUTTON_FONT
      },
      onClick: this.onClick
    }, this.$createElement("view", {
      position: {
        x: 0,
        y: 0
      },
      size: {
        width: WIDTH$4,
        height: 0.85
      },
      bgColor: PANEL.header
    }, this.$createElement("view", {
      text: "\u6218 \u6597",
      position: {
        x: 0,
        y: 0
      },
      size: {
        width: WIDTH$4,
        height: 0.85
      },
      style: {
        font: TITLE_FONT,
        fillStyle: PANEL.gold
      }
    })), this.$createElement("view", {
      position: {
        x: 0,
        y: 0.85
      },
      size: {
        width: WIDTH$4,
        height: 0.04
      },
      bgColor: PANEL.divider
    }), this.$createElement("view", {
      position: {
        x: 0.6,
        y: 1.1
      },
      size: {
        width: 9.8,
        height: 2.5
      },
      bgColor: PANEL.stripe,
      border: BUTTON_BORDER
    }, this.$createElement("view", {
      image: "enemys",
      position: {
        x: 0.8,
        y: 0.1
      },
      size: {
        width: 2.3,
        height: 2.3
      },
      sposition: {
        sx: this.enemyFrames(),
        sy: enemy.sy
      },
      spixelRatio: {
        swidth: 1,
        sheight: 1
      }
    }), this.$createElement("view", {
      text: "VS",
      position: {
        x: 4.25,
        y: 0.75
      },
      size: {
        width: 1.3,
        height: 1
      },
      style: {
        font: TITLE_FONT,
        textAlign: 'center',
        fillStyle: PANEL.gold
      }
    }), this.$createElement("view", {
      image: "Characters/hero.png",
      position: {
        x: 6.7,
        y: 0.1
      },
      size: {
        width: 2.3,
        height: 2.3
      }
      // sy=0 为朝下（正面朝向玩家），sx 0→3 交替站立/迈步
      ,
      sposition: {
        sx: this.heroFrames(),
        sy: 0
      },
      spixelRatio: {
        swidth: 1,
        sheight: 1
      }
    })), this.$createElement("view", {
      position: {
        x: 0.6,
        y: 3.85
      }
    }, this.renderProperty(enemy, 'left')), this.$createElement("view", {
      position: {
        x: 6.1,
        y: 3.85
      }
    }, this.renderProperty(hero, 'left')), this.$createElement("view", {
      position: {
        x: 0.6,
        y: 7.1
      },
      size: {
        width: 9.8,
        height: 0.04
      },
      bgColor: PANEL.line
    }), this.battleMsg && this.$createElement("view", {
      position: {
        x: 0,
        y: 7.7
      },
      size: {
        width: WIDTH$4,
        height: 0.9
      },
      style: {
        font: TITLE_FONT,
        textAlign: 'center'
      }
    }, this.$createElement("view", {
      text: this.battleMsg,
      size: {
        width: WIDTH$4,
        height: 0.9
      },
      style: {
        fillStyle: this.lose ? PANEL.danger : PANEL.gold
      }
    })), this.battleMsg && this.$createElement("view", {
      text: "\u8FD4 \u56DE",
      position: {
        x: (WIDTH$4 - 4) / 2,
        y: 9.3
      },
      size: {
        width: 4,
        height: 0.9
      },
      bgColor: PANEL.header,
      border: BUTTON_BORDER,
      style: {
        font: BUTTON_FONT,
        fillStyle: PANEL.text
      },
      onClick: this.onReturn
    }));
  }
};

// 表头金色、表体浅色，所有使用 Table 的面板自动继承同一套文字风格。
const DEFAULT_TITLE_STYLE = {
  font: SECTION_FONT,
  textAlign: "center",
  fillStyle: PANEL.gold
};
const DEFAULT_BODY_STYLE = {
  font: SECTION_FONT,
  textAlign: "center",
  fillStyle: PANEL.text
};
var Table = {
  renderHeader(columns, startY, headerStep, titleStyle) {
    let x = 0;
    return columns.map(column => {
      const {
        title,
        width = 1
      } = column;
      const cellX = x;
      x += width;
      return this.$createElement("view", {
        position: {
          x: cellX,
          y: startY
        },
        size: {
          width,
          height: headerStep
        }
      }, title != null && title !== "" ? this.$createElement("view", {
        text: title,
        size: {
          width,
          height: headerStep
        },
        style: {
          ...DEFAULT_TITLE_STYLE,
          ...titleStyle
        }
      }) : null);
    });
  },
  render() {
    const {
      dataSource,
      columns,
      dataExtra,
      rowStep = 1,
      startY = 0,
      showHeader = false,
      headerStep = 1,
      titleStyle
    } = this.props;
    const hasHeader = showHeader && columns.some(({
      title
    }) => title != null && title !== "");
    const rowsStartY = startY + (hasHeader ? headerStep : 0);
    return this.$createElement("view", this.props, hasHeader ? this.renderHeader(columns, startY, headerStep, titleStyle) : null, dataSource.map((rowData, rowIndex) => {
      let x = 0;
      return columns.map((column, columnIndex) => {
        const {
          dataIndex,
          width = 1,
          height = 1,
          render
        } = column;
        const cellX = x;
        x += width;
        return this.$createElement("view", {
          position: {
            x: cellX,
            y: rowsStartY + rowIndex * rowStep
          },
          size: {
            width,
            height
          }
        }, render ? render.call(this, {
          rowData,
          rowIndex,
          columnIndex,
          column,
          dataExtra
        }) : this.$createElement("view", {
          text: rowData[dataIndex],
          style: DEFAULT_BODY_STYLE
        }));
      });
    }));
  }
};

// 表格所有数据列共用同一套文字风格，只有「损失」列按危险程度覆盖颜色。
const CELL_STYLE = {
  font: SECTION_FONT,
  textAlign: "center",
  fillStyle: PANEL.text
};
const PAGE_SIZE = 10;
const WIDTH$3 = 11;
const HEIGHT$2 = 11;

// 列宽合计 10.2，配合 x=0.25 让表格左右各留约 0.4 格。
const columns = [{
  title: null,
  width: 1,
  height: 1,
  render({
    rowIndex
  }) {
    return this.$createElement("view", {
      image: "enemys",
      sposition: {
        sx: 0,
        sy: rowIndex
      },
      size: {
        width: 1,
        height: 1
      }
    });
  }
}, {
  title: "名字",
  width: 1.9,
  height: 1,
  dataIndex: "name",
  render({
    rowData,
    column
  }) {
    return this.$createElement("view", {
      text: rowData[column.dataIndex],
      size: {
        width: column.width,
        height: column.height
      },
      style: CELL_STYLE
    });
  }
}, {
  // 本层还活着的数量：同名怪可能有多只，死了的不计入。
  title: "数量",
  width: 1,
  height: 1,
  dataIndex: "count",
  render({
    rowData,
    column
  }) {
    return this.$createElement("view", {
      text: rowData[column.dataIndex],
      size: {
        width: column.width,
        height: column.height
      },
      style: CELL_STYLE
    });
  }
}, {
  title: "生命",
  width: 1.4,
  height: 1,
  dataIndex: "hp",
  render({
    rowData,
    column
  }) {
    return this.$createElement("view", {
      text: rowData[column.dataIndex],
      size: {
        width: column.width,
        height: column.height
      },
      style: CELL_STYLE
    });
  }
}, {
  title: "攻击",
  width: 1.8,
  height: 1,
  dataIndex: "atk",
  render({
    rowData,
    column
  }) {
    return this.$createElement("view", {
      text: rowData[column.dataIndex],
      size: {
        width: column.width,
        height: column.height
      },
      style: CELL_STYLE
    });
  }
}, {
  title: "防御",
  width: 1.8,
  height: 1,
  dataIndex: "def",
  render({
    rowData,
    column
  }) {
    return this.$createElement("view", {
      text: rowData[column.dataIndex],
      size: {
        width: column.width,
        height: column.height
      },
      style: CELL_STYLE
    });
  }
}, {
  title: "损失",
  width: 2.3,
  height: 1,
  dataIndex: "battleResult",
  render({
    rowData,
    column
  }) {
    // checkBattle 返回 { value, danger }；danger 表示这一战会耗光当前血量。
    const result = rowData[column.dataIndex] || {
      value: "-",
      danger: false
    };
    const style = {
      ...CELL_STYLE,
      fillStyle: result.danger ? PANEL.danger : PANEL.text
    };
    return this.$createElement("view", {
      text: String(result.value),
      size: {
        width: column.width,
        height: column.height
      },
      style: style
    });
  }
}];

// 只算纯数据，不在这里返回 JSX：本函数在 onCreate 里被普通调用，
// this 不是组件实例，JSX 编译出的 this.$createElement 会抛错。
function checkBattle(enemy, hero) {
  if (hero.atk > enemy.def) {
    if (hero.def >= enemy.atk) {
      return {
        value: 0,
        danger: false
      };
    }
    // 战斗是勇士先手、交替出手：杀死怪物需要 N=ceil(hp/dmg) 刀，
    // 但最后一刀落下时战斗已结束，怪物只反击 N-1 次。
    // 原用 floor 在 hp 被 dmg 整除时会多算一次反击，把能打的怪误标成致命。
    const hits = Math.ceil(enemy.hp / (hero.atk - enemy.def));
    const counterCount = Math.max(0, hits - 1);
    const needHp = (enemy.atk - hero.def) * counterCount;
    return {
      value: needHp,
      danger: hero.hp <= needHp
    };
  }
  return {
    value: "-",
    danger: false
  };
}
var EnemyInfo = {
  // 图鉴只展示当前地图出现的怪物：地图图块值经 mapping.dat 映射到
  // { type, name }，type==='enemys' 的才是怪物。
  // 已死亡的怪物不再列出：逐格判断该格是否还存在（未被 removeBlock 摘掉、
  // 也未被标记为已击杀），同种怪只统计仍存活的那几只。
  rebuild() {
    const {
      mapId,
      save
    } = this.$state;
    const map = this.$loader.getResource("maps")[mapId];
    const mapping = this.$loader.getResource("mapping");
    const spriteEnemys = this.$loader.getResource("sprites").enemys;
    const destroyed = save.mapsDestroyTerrains || {};
    const killed = save.killedMonsters || {};
    // 每只怪按「种类 + 数量」聚合：同名怪活着的算一只，死的不计。
    const names = Object.create(null);
    const alive = (x, y) => {
      const key = getBlockKey(mapId, x, y);
      return !destroyed[key] && !killed[key];
    };
    const collect = (value, x, y) => {
      if (!value) return;
      const info = mapping && mapping[value];
      if (!info || info.type !== "enemys") return;
      if (!alive(x, y)) return;
      names[info.name] = (names[info.name] || 0) + 1;
    };
    if (map) {
      (map.mapTerrains || []).forEach((row, y) => row.forEach((value, x) => collect(value, x, y)));
      (map.mapEvents || []).forEach(item => collect(item.value, item.x, item.y));
    }
    this.dataSource = Object.keys(names).map(name => {
      const enemy = spriteEnemys[name];
      return enemy ? {
        ...enemy,
        count: names[name]
      } : null;
    }).filter(Boolean).sort((a, b) => (a.sy || 0) - (b.sy || 0)).map(enemy => ({
      ...enemy,
      battleResult: checkBattle(enemy, save.hero)
    }));
    this.sourceMapId = mapId;
    this.page = 0;
  },
  onCreate() {
    this.rebuild();
  },
  turnPage(delta) {
    const max = Math.max(0, Math.ceil(this.dataSource.length / PAGE_SIZE) - 1);
    const p = this.page + delta;
    this.page = p < 0 ? 0 : p > max ? max : p;
  },
  onPrev(e) {
    e.cancelBubble = true;
    this.turnPage(-1);
  },
  onNext(e) {
    e.cancelBubble = true;
    this.turnPage(1);
  },
  onClose(e) {
    e.cancelBubble = true;
    this.$event.emit(toggleShowEnemyInfo);
  },
  renderSection(y, title) {
    return this.$createElement("view", {
      position: {
        x: 0.25,
        y
      },
      size: {
        width: WIDTH$3 - 0.5,
        height: 0.5
      },
      bgColor: PANEL.header
    }, this.$createElement("view", {
      text: title,
      position: {
        x: 0.2,
        y: 0
      },
      size: {
        width: WIDTH$3 - 0.9,
        height: 0.5
      },
      style: {
        font: SECTION_FONT,
        textAlign: "left",
        fillStyle: PANEL.gold
      }
    }));
  },
  renderButton(x, text, onClick, highlight) {
    return this.$createElement("view", {
      text: text,
      position: {
        x,
        y: 9.72
      },
      size: {
        width: 2.8,
        height: 0.78
      },
      bgColor: PANEL.header,
      border: BUTTON_BORDER,
      style: {
        font: BUTTON_FONT,
        fillStyle: highlight ? PANEL.gold : PANEL.text
      },
      onClick: onClick
    });
  },
  render() {
    // 组件实例可能被 diff 复用，换层后必须重建数据源，否则还显示上一层的怪
    if (this.sourceMapId !== this.$state.mapId) {
      this.rebuild();
    }
    const start = this.page * PAGE_SIZE;
    const pageData = this.dataSource.slice(start, start + PAGE_SIZE).map((row, i) => ({
      ...row,
      sy: row.sy != null ? row.sy : start + i
    }));
    const max = Math.max(0, Math.ceil(this.dataSource.length / PAGE_SIZE) - 1);
    const pagedColumns = columns.map(col => {
      if (col.title === null) {
        return {
          ...col,
          render: ({
            rowData
          }) => this.$createElement("view", {
            image: "enemys",
            sposition: {
              sx: 0,
              sy: rowData.sy
            },
            size: {
              width: 1,
              height: 1
            }
          })
        };
      }
      return col;
    });
    return this.$createElement("view", {
      position: {
        x: this.$config.screen.width / 2,
        y: this.$config.screen.height / 2
      },
      size: {
        width: WIDTH$3,
        height: HEIGHT$2
      },
      align: "center",
      verticalAlign: "middle",
      bgColor: PANEL.panel,
      border: PANEL_BORDER
    }, this.$createElement("view", {
      position: {
        x: 0,
        y: 0
      },
      size: {
        width: WIDTH$3,
        height: 0.95
      },
      bgColor: PANEL.header
    }, this.$createElement("view", {
      text: "\u672C\u5C42\u602A\u7269",
      position: {
        x: 0,
        y: 0
      },
      size: {
        width: WIDTH$3,
        height: 0.95
      },
      style: {
        font: TITLE_FONT,
        fillStyle: PANEL.gold
      }
    }), this.$createElement("view", {
      text: `第${this.page + 1}/${max + 1}页`
      // 引擎的 textAlign:right 以 position.x 为文字右边缘（向左延伸）
      ,
      position: {
        x: 10.4,
        y: 0
      },
      size: {
        width: 3,
        height: 0.95
      },
      style: {
        font: LIST_FONT,
        textAlign: "right",
        fillStyle: PANEL.muted
      }
    })), this.$createElement("view", {
      position: {
        x: 0,
        y: 0.95
      },
      size: {
        width: WIDTH$3,
        height: 0.04
      },
      bgColor: PANEL.divider
    }), this.renderSection(1.12, "本层出没"), this.dataSource.length ? this.$createElement("view", {
      position: {
        x: 0.25,
        y: 1.72
      }
    }, this.$createElement(Table, {
      dataSource: pageData,
      columns: pagedColumns,
      showHeader: true,
      headerStep: 0.65,
      rowStep: 0.72,
      titleStyle: {
        font: LIST_FONT,
        textAlign: "center",
        fillStyle: PANEL.gold
      }
    })) : this.$createElement("view", {
      text: "\u672C\u5C42\u6CA1\u6709\u602A\u7269",
      position: {
        x: 2.5,
        y: 4.5
      },
      size: {
        width: 6,
        height: 1
      },
      style: {
        font: DIALOG_FONT,
        textAlign: "center",
        fillStyle: PANEL.muted
      }
    }), this.renderButton(0.5, "上一页", this.onPrev, false), this.renderButton(4.1, "返 回", this.onClose, true), this.renderButton(7.7, "下一页", this.onNext, false));
  }
};

const SPEEDS = [{
  label: "慢",
  stepMs: 220
}, {
  label: "正常",
  stepMs: 140
}, {
  label: "快",
  stepMs: 90
}];

// 设置面板：声音 / 画面 / 操作三个分区，开关与速度都可直接点选。
// 设置写在 save.settings 里，随存档保存；点按钮或「返回」关闭。
var Config = {
  getSettings() {
    const save = this.$state.save;
    if (!save.settings) {
      save.settings = {
        bgm: true,
        se: true,
        showFps: true,
        stepMs: 140,
        cheatMode: false,
        quickBattle: false
      };
    }
    // 旧存档没有该字段时同样默认关闭作弊模式：作弊是需要主动开启的特权
    if (save.settings.cheatMode === undefined) {
      save.settings.cheatMode = false;
    }
    // 旧存档默认关闭快速战斗，保留原来的战斗面板体验
    if (save.settings.quickBattle === undefined) {
      save.settings.quickBattle = false;
    }
    return save.settings;
  },
  onToggle(e) {
    e.cancelBubble = true;
    const key = e.props?.toggleKey;
    if (!key) {
      return;
    }
    const settings = this.getSettings();
    settings[key] = !settings[key];
    if (key === "bgm" || key === "se") {
      this.$sound.setEnabled(key, settings[key]);
      // 重新打开背景音乐时立刻恢复当前层 BGM，不必等到下次换层
      if (key === "bgm" && settings.bgm && this.$state.map && this.$state.map.bgm) {
        this.$sound.play("bgm", this.$state.map.bgm);
      }
    }
    if (key === "quickBattle") {
      this.$event.emit("message", settings.quickBattle ? "快速战斗：开（直接结算）" : "快速战斗：关（显示面板）");
    } else {
      this.$event.emit("message", settings[key] ? "已开启" : "已关闭");
    }
  },
  onSpeedSet(e) {
    e.cancelBubble = true;
    const stepMs = e.props?.speedMs;
    if (!stepMs) {
      return;
    }
    this.getSettings().stepMs = stepMs;
    const speed = SPEEDS.find(item => item.stepMs === stepMs) || SPEEDS[1];
    this.$event.emit("message", "行走速度：" + speed.label);
  },
  // 保留循环切换入口，供外部事件直接调用（面板内已改为三选一按钮）
  onSpeed(e) {
    if (e) {
      e.cancelBubble = true;
    }
    const settings = this.getSettings();
    const index = SPEEDS.findIndex(item => item.stepMs === settings.stepMs);
    const next = SPEEDS[(index + 1) % SPEEDS.length];
    settings.stepMs = next.stepMs;
    this.$event.emit("message", "行走速度：" + next.label);
  },
  onClose(e) {
    if (e) {
      e.cancelBubble = true;
    }
    this.$event.emit("toggleShowConfig");
  },
  renderSection(y, title) {
    return this.$createElement("view", {
      position: {
        x: 0.5,
        y
      },
      size: {
        width: 11,
        height: 0.55
      },
      bgColor: PANEL.header
    }, this.$createElement("view", {
      text: title,
      position: {
        x: 0.25,
        y: 0
      },
      size: {
        width: 10.5,
        height: 0.55
      },
      style: {
        font: SECTION_FONT,
        textAlign: "left",
        fillStyle: PANEL.gold
      }
    }));
  },
  renderToggleRow(y, label, toggleKey, value) {
    const on = !!value;
    return this.$createElement("view", {
      position: {
        x: 0.5,
        y
      },
      size: {
        width: 11,
        height: 0.72
      },
      bgColor: Math.round(y * 10) % 2 ? PANEL.stripe : undefined
    }, this.$createElement("view", {
      text: label,
      position: {
        x: 0.25,
        y: 0
      },
      size: {
        width: 7.6,
        height: 0.72
      },
      style: {
        font: SECTION_FONT,
        textAlign: "left",
        fillStyle: PANEL.text
      }
    }), this.$createElement("view", {
      text: on ? "开" : "关",
      toggleKey: toggleKey,
      position: {
        x: 8.2,
        y: 0.06
      },
      size: {
        width: 2.5,
        height: 0.6
      },
      bgColor: on ? PANEL.onBg : PANEL.offBg,
      border: on ? ON_BORDER : OFF_BORDER,
      style: {
        font: SECTION_FONT,
        fillStyle: on ? PANEL.on : PANEL.off
      },
      onClick: this.onToggle
    }));
  },
  renderSpeedRow(y, current) {
    return this.$createElement("view", {
      position: {
        x: 0.5,
        y
      },
      size: {
        width: 11,
        height: 0.72
      },
      bgColor: Math.round(y * 10) % 2 ? PANEL.stripe : undefined
    }, this.$createElement("view", {
      text: "\u884C\u8D70\u901F\u5EA6",
      position: {
        x: 0.25,
        y: 0
      },
      size: {
        width: 4.6,
        height: 0.72
      },
      style: {
        font: SECTION_FONT,
        textAlign: "left",
        fillStyle: PANEL.text
      }
    }), SPEEDS.map((speed, index) => {
      const active = speed.stepMs === current;
      return this.$createElement("view", {
        text: speed.label,
        speedMs: speed.stepMs,
        position: {
          x: 5.1 + index * 1.95,
          y: 0.06
        },
        size: {
          width: 1.75,
          height: 0.6
        },
        bgColor: active ? PANEL.goldBg : PANEL.offBg,
        border: active ? ACTIVE_BORDER : BUTTON_BORDER,
        style: {
          font: SMALL_FONT,
          fillStyle: active ? PANEL.gold : PANEL.muted
        },
        onClick: this.onSpeedSet
      });
    }));
  },
  render() {
    const width = 12;
    const height = 9.7;
    const settings = this.getSettings();
    return this.$createElement("view", {
      align: "center",
      verticalAlign: "middle",
      position: {
        x: this.$config.screen.width / 2,
        y: this.$config.screen.height / 2
      },
      size: {
        width,
        height
      },
      bgColor: PANEL.panel,
      border: PANEL_BORDER
    }, this.$createElement("view", {
      position: {
        x: 0,
        y: 0
      },
      size: {
        width,
        height: 1
      },
      bgColor: PANEL.header
    }, this.$createElement("view", {
      text: "\u8BBE \u7F6E",
      position: {
        x: 0,
        y: 0
      },
      size: {
        width,
        height: 1
      },
      style: {
        font: TITLE_FONT,
        fillStyle: PANEL.gold
      }
    })), this.$createElement("view", {
      position: {
        x: 0,
        y: 1
      },
      size: {
        width,
        height: 0.04
      },
      bgColor: PANEL.divider
    }), this.renderSection(1.15, "声 音"), this.renderToggleRow(1.8, "背景音乐", "bgm", settings.bgm !== false), this.renderToggleRow(2.52, "音  效", "se", settings.se !== false), this.renderSection(3.34, "画 面"), this.renderToggleRow(3.99, "显示 FPS", "showFps", settings.showFps !== false), this.renderSection(4.81, "操 作"), this.renderSpeedRow(5.46, settings.stepMs), this.renderToggleRow(6.18, "作弊模式（右键瞬移）", "cheatMode", settings.cheatMode !== false), this.renderToggleRow(6.9, "快速战斗（跳过战斗面板）", "quickBattle", !!settings.quickBattle), this.$createElement("view", {
      text: "\u63D0\u793A\uFF1A\u4F5C\u5F0A\u53EF\u53F3\u952E\u77AC\u79FB\uFF1B\u5FEB\u901F\u6218\u6597\u76F4\u63A5\u7ED3\u7B97\uFF0C\u4E0D\u5F39\u6218\u6597\u7A97",
      position: {
        x: 0.5,
        y: 7.72
      },
      size: {
        width: 11,
        height: 0.5
      },
      style: {
        font: SMALL_FONT,
        textAlign: "left",
        fillStyle: PANEL.muted
      }
    }), this.$createElement("view", {
      position: {
        x: 0.5,
        y: 8.35
      },
      size: {
        width: 11,
        height: 0.04
      },
      bgColor: PANEL.line
    }), this.$createElement("view", {
      text: "\u8FD4 \u56DE",
      position: {
        x: 4,
        y: 8.65
      },
      size: {
        width: 4,
        height: 0.8
      },
      bgColor: PANEL.header,
      border: BUTTON_BORDER,
      style: {
        font: BUTTON_FONT,
        fillStyle: PANEL.text
      },
      onClick: this.onClose
    }));
  }
};

// 存档 / 读档共用一个弹窗：2 列 × 3 行共 6 个槽位。
// 每个槽位显示缩略截图、楼层、等级/生命/攻防、金币钥匙与保存时间。
const THUMB_W = 8;
const THUMB_H = 4.5;
var SaveSlots = {
  onCreate() {
    this.shotCache = Object.create(null);
  },
  isSaveMode() {
    return this.props.mode === "save";
  },
  onClose(e) {
    if (e) {
      e.cancelBubble = true;
    }
    this.$event.emit(this.isSaveMode() ? "toggleSaveSlots" : "toggleLoadSlots");
  },
  onSlotClick(e) {
    e.cancelBubble = true;
    const index = e.props.index;
    this.$event.emit(this.isSaveMode() ? "saveToSlot" : "loadFromSlot", index);
  },
  onClear(e) {
    e.cancelBubble = true;
    this.$event.emit("clearSaveSlot", e.props.index);
  },
  // data: URL 解码成 Image 后注册进 Loader 的图片表，渲染时按 image key 取用。
  // 同一槽位的图片解码一次即可，避免 render() 每帧重建 Image。
  ensureShot(index, shot) {
    if (!shot) {
      return null;
    }
    const key = `saveShot${index}`;
    let entry = this.shotCache[index];
    if (!entry || entry.url !== shot) {
      const img = new Image();
      entry = {
        url: shot,
        img,
        ready: false
      };
      this.shotCache[index] = entry;
      img.onload = () => {
        // 同一槽位连续快速覆盖保存时，旧图可能后解码完成；只让最后一次生效
        if (this.shotCache[index] !== entry) {
          return;
        }
        entry.ready = true;
        const images = this.$loader.getResource("image");
        if (images) {
          images[key] = img;
        }
      };
      img.src = shot;
    }
    return entry.ready ? key : null;
  },
  formatTime(timestamp) {
    if (!timestamp) {
      return "";
    }
    const d = new Date(timestamp);
    const pad = n => String(n).padStart(2, "0");
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  },
  floorName(mapId) {
    const maps = this.$loader.getResource("maps") || {};
    return getFloorName(mapId, maps[mapId]);
  },
  renderLine(x, y, width, text, color = PANEL.text, font = SECTION_FONT) {
    return this.$createElement("view", {
      text: text,
      position: {
        x,
        y
      },
      size: {
        width,
        height: 0.44
      },
      style: {
        font,
        textAlign: "left",
        fillStyle: color
      }
    });
  },
  renderCard(index, slot, x, y) {
    const data = slot && slot.save;
    const hero = data && data.hero || {};
    const items = data && data.items || {};
    const shotKey = slot && this.ensureShot(index, slot.shot);
    const title = `存档 ${index + 1}`;
    return this.$createElement("view", {
      position: {
        x,
        y
      },
      size: {
        width: 8.2,
        height: 3
      },
      bgColor: slot ? PANEL.stripe : PANEL.emptyBg,
      border: BUTTON_BORDER,
      onClick: this.onSlotClick,
      index: index
    }, this.renderLine(0.2, 0.08, 3, title, PANEL.gold, BUTTON_FONT), slot ? this.$createElement("view", {
      image: shotKey || undefined,
      bgColor: shotKey ? undefined : PANEL.offBg,
      position: {
        x: 0.2,
        y: 0.52
      },
      size: {
        width: THUMB_W * 0.4,
        height: THUMB_H * 0.4
      },
      spixelRatio: {
        swidth: THUMB_W,
        sheight: THUMB_H
      },
      border: BUTTON_BORDER
    }, shotKey ? null : this.$createElement("view", {
      text: "\u65E0\u622A\u56FE",
      position: {
        x: 0,
        y: 0
      },
      size: {
        width: THUMB_W * 0.4,
        height: THUMB_H * 0.4
      },
      style: {
        font: SECTION_FONT,
        fillStyle: PANEL.muted
      }
    })) : this.$createElement("view", {
      text: "\u7A7A\u5B58\u6863",
      position: {
        x: 0.2,
        y: 1.3
      },
      size: {
        width: 3.2,
        height: 0.5
      },
      bgColor: PANEL.emptyBg,
      border: BUTTON_BORDER,
      style: {
        font: SECTION_FONT,
        fillStyle: PANEL.muted
      }
    }), slot ? this.$createElement("view", null, this.renderLine(3.6, 0.52, 4.4, `楼层：${this.floorName(data.mapId)}`), this.renderLine(3.6, 1.02, 4.4, `等级 ${hero.lv || 0} · 生命 ${hero.hp || 0}`), this.renderLine(3.6, 1.52, 4.4, `攻击 ${hero.atk || 0} · 防御 ${hero.def || 0}`), this.renderLine(3.6, 2.02, 4.4, `金币 ${data.money || 0} · 钥 ${items.yellowKey || 0}/${items.blueKey || 0}/${items.redKey || 0}`, PANEL.text, SMALL_FONT), this.renderLine(0.2, 2.55, 6, this.formatTime(slot.savedAt), PANEL.muted, SECTION_FONT), this.$createElement("view", {
      text: "\u6E05\u9664",
      position: {
        x: 6.6,
        y: 0.06
      },
      size: {
        width: 1.4,
        height: 0.45
      },
      bgColor: PANEL.dangerBg,
      border: BUTTON_BORDER,
      style: {
        font: SMALL_FONT,
        fillStyle: PANEL.danger
      },
      onClick: this.onClear,
      index: index
    })) : null);
  },
  render() {
    const width = 18;
    const height = 12.2;
    const mode = this.isSaveMode() ? "save" : "load";
    const slots = listSlots();
    const hint = mode === "save" ? "点击存档位保存当前进度（会覆盖原存档）" : "点击存档位读取进度";
    return this.$createElement("view", {
      align: "center",
      verticalAlign: "middle",
      position: {
        x: this.$config.screen.width / 2,
        y: this.$config.screen.height / 2
      },
      size: {
        width,
        height
      },
      bgColor: PANEL.panel,
      border: PANEL_BORDER
    }, this.$createElement("view", {
      position: {
        x: 0,
        y: 0
      },
      size: {
        width,
        height: 1
      },
      bgColor: PANEL.header
    }, this.$createElement("view", {
      text: mode === "save" ? "存档" : "读档",
      position: {
        x: 0,
        y: 0
      },
      size: {
        width,
        height: 1
      },
      style: {
        font: TITLE_FONT,
        fillStyle: PANEL.gold
      }
    })), this.$createElement("view", {
      position: {
        x: 0,
        y: 1
      },
      size: {
        width,
        height: 0.04
      },
      bgColor: PANEL.divider
    }), this.renderLine(0.5, 1.12, 17, hint, PANEL.muted, SECTION_FONT), slots.map((slot, index) => this.renderCard(index, slot, index % 2 === 0 ? 0.5 : 9.3, 1.6 + Math.floor(index / 2) * (3 + 0.25))), this.$createElement("view", {
      position: {
        x: 0.5,
        y: 11.25
      },
      size: {
        width: 17,
        height: 0.04
      },
      bgColor: PANEL.line
    }), this.$createElement("view", {
      text: "\u8FD4 \u56DE",
      position: {
        x: 6.5,
        y: 11.45
      },
      size: {
        width: 5,
        height: 0.7
      },
      bgColor: PANEL.header,
      border: BUTTON_BORDER,
      style: {
        font: BUTTON_FONT,
        fillStyle: PANEL.text
      },
      onClick: this.onClose
    }));
  }
};

// 根据击败怪物数给出冒险称号，About 与角色档案共用，避免两处文案漂移。
function rankOf(kills) {
  const count = Number(kills) || 0;
  if (count >= 100) return "塔中王者";
  if (count >= 50) return "身经百战";
  if (count >= 20) return "小试牛刀";
  if (count >= 1) return "初出茅庐";
  return "尚未启程";
}

const WIDTH$2 = 14;
const HEIGHT$1 = 9.2;

// 简介只写玩法要点，不剧透具体楼层。
const BRIEF = ["魔塔是一款经典策略 RPG：攀登高塔，击败怪物，收集钥匙与装备。", "每次战斗都会消耗生命，攻击、防御与治疗都要精打细算。", "「洞察」看属性与损耗，「罗盘」直达已探索的楼层。", "6 份存档保存进度；作弊模式默认关闭，可在「设置」里开启。"];
var About = {
  getData() {
    const save = this.$state.save;
    if (!save.stats) {
      save.stats = {
        kills: 0,
        steps: 0,
        visited: [],
        startedAt: Date.now()
      };
    }
    if (!save.stats.startedAt) {
      save.stats.startedAt = Date.now();
    }
    return save;
  },
  formatTime(startedAt) {
    const total = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor(total % 3600 / 60);
    const seconds = total % 60;
    const pad = n => String(n).padStart(2, "0");
    return hours ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
  },
  onClose(e) {
    e.cancelBubble = true;
    this.$event.emit(toggleShowAbout);
  },
  // 返回标题：弹窗清理统一交给 gotoTitle 事件处理，避免各触发点各清一遍漏掉
  onTitle(e) {
    e.cancelBubble = true;
    this.$event.emit(gotoTitle);
  },
  renderSection(y, title) {
    return this.$createElement("view", {
      position: {
        x: 0.5,
        y
      },
      size: {
        width: WIDTH$2 - 1,
        height: 0.55
      },
      bgColor: PANEL.header
    }, this.$createElement("view", {
      text: title,
      position: {
        x: 0.25,
        y: 0
      },
      size: {
        width: WIDTH$2 - 1.5,
        height: 0.55
      },
      style: {
        font: SECTION_FONT,
        textAlign: "left",
        fillStyle: PANEL.gold
      }
    }));
  },
  renderBrief(y, text) {
    return this.$createElement("view", {
      text: text,
      position: {
        x: 0.75,
        y
      },
      size: {
        width: WIDTH$2 - 1.5,
        height: 0.5
      },
      style: {
        font: SECTION_FONT,
        textAlign: "left",
        fillStyle: PANEL.text
      }
    });
  },
  // x 为列起点；引擎的 textAlign:right 以 position.x 为右边缘，所以右侧数值单独算坐标
  renderStat(x, y, label, value) {
    return this.$createElement("view", {
      position: {
        x,
        y
      },
      size: {
        width: 6,
        height: 0.58
      }
    }, this.$createElement("view", {
      text: label,
      position: {
        x: 0,
        y: 0
      },
      size: {
        width: 3,
        height: 0.58
      },
      style: {
        font: SECTION_FONT,
        textAlign: "left",
        fillStyle: PANEL.text
      }
    }), this.$createElement("view", {
      text: String(value),
      position: {
        x: 5.9,
        y: 0
      },
      size: {
        width: 2.9,
        height: 0.58
      },
      style: {
        font: BUTTON_FONT,
        textAlign: "right",
        fillStyle: PANEL.gold
      }
    }));
  },
  renderButton(x, text, onClick, highlight) {
    return this.$createElement("view", {
      text: text,
      position: {
        x,
        y: 7.9
      },
      size: {
        width: 3.6,
        height: 0.85
      },
      bgColor: highlight ? PANEL.goldBg : PANEL.header,
      border: highlight ? BUTTON_BORDER : {
        width: 1,
        color: PANEL.line
      },
      style: {
        font: BUTTON_FONT,
        fillStyle: highlight ? PANEL.gold : PANEL.text
      },
      onClick: onClick
    });
  },
  render() {
    const save = this.getData();
    const {
      stats
    } = save;
    const visited = Array.isArray(stats.visited) ? stats.visited : [];
    const totalFloors = Array.isArray(save.floors) ? save.floors.length : 27;
    const rank = rankOf(stats.kills || 0);
    return this.$createElement("view", {
      position: {
        x: this.$config.screen.width / 2,
        y: this.$config.screen.height / 2
      },
      size: {
        width: WIDTH$2,
        height: HEIGHT$1
      },
      align: "center",
      verticalAlign: "middle",
      bgColor: PANEL.panel,
      border: PANEL_BORDER
    }, this.$createElement("view", {
      position: {
        x: 0,
        y: 0
      },
      size: {
        width: WIDTH$2,
        height: 1
      },
      bgColor: PANEL.header
    }, this.$createElement("view", {
      text: "\u5173\u4E8E\u9B54\u5854",
      position: {
        x: 0,
        y: 0
      },
      size: {
        width: WIDTH$2,
        height: 1
      },
      style: {
        font: TITLE_FONT,
        fillStyle: PANEL.gold
      }
    }), this.$createElement("view", {
      text: rank,
      position: {
        x: WIDTH$2 - 0.4,
        y: 0
      },
      size: {
        width: 4,
        height: 1
      },
      style: {
        font: SECTION_FONT,
        textAlign: "right",
        fillStyle: PANEL.muted
      }
    })), this.$createElement("view", {
      position: {
        x: 0,
        y: 1
      },
      size: {
        width: WIDTH$2,
        height: 0.04
      },
      bgColor: PANEL.divider
    }), this.renderSection(1.15, "游戏简介"), BRIEF.map((line, index) => this.renderBrief(1.85 + index * 0.55, line)), this.renderSection(4.25, "冒险概况"), this.renderStat(0.5, 5.0, "击败怪物", `${stats.kills || 0} 只`), this.renderStat(7.2, 5.0, "行走步数", `${stats.steps || 0} 步`), this.renderStat(0.5, 5.62, "探索楼层", `${visited.length}/${totalFloors} 层`), this.renderStat(7.2, 5.62, "游戏时长", this.formatTime(stats.startedAt)), this.$createElement("view", {
      text: `当前称号：${rank}`,
      position: {
        x: 3,
        y: 6.5
      },
      size: {
        width: WIDTH$2 - 6,
        height: 0.7
      },
      style: {
        font: DIALOG_FONT,
        textAlign: "center",
        fillStyle: PANEL.gold
      }
    }), this.$createElement("view", {
      position: {
        x: 0.5,
        y: 7.4
      },
      size: {
        width: WIDTH$2 - 1,
        height: 0.04
      },
      bgColor: PANEL.line
    }), this.renderButton(3.1, "返回标题", this.onTitle, false), this.renderButton(7.3, "返 回", this.onClose, true));
  }
};

const WIDTH$1 = 13;
const HEIGHT = 10.5;

// 统计地图里出现过的某一类图元种类数（按 mapping.dat 的 name 去重）。
// 纯数据函数，不能用 this，也不要在里面写 JSX。
function countTypes(map, mapping, type) {
  const names = Object.create(null);
  const collect = value => {
    const info = mapping && mapping[value];
    if (info && info.type === type) {
      names[info.name] = true;
    }
  };
  if (map) {
    (map.mapTerrains || []).forEach(row => row.forEach(collect));
    (map.mapEvents || []).forEach(item => collect(item.value));
  }
  return Object.keys(names).length;
}
var FloorInfo = {
  onCreate() {
    this.pendingShopIds = new Set();
  },
  // 商店 JSON 是按需加载的，直接读 getResource("shops") 可能是空的，
  // 本层商店名会一直显示「无」。这里补齐所有已登记商店，数据到位后自动重绘。
  ensureShopData() {
    const shops = this.$loader.getResource("shops");
    (this.$state.save.shops || []).forEach(shopId => {
      if (shops[shopId] || this.pendingShopIds.has(shopId)) {
        return;
      }
      this.pendingShopIds.add(shopId);
      this.$loader.loadShop(shopId).then(() => {
        this.pendingShopIds.delete(shopId);
      });
    });
  },
  onClose(e) {
    e.cancelBubble = true;
    this.$event.emit(toggleShowFloorInfo);
  },
  // 直接跳到本层怪物图鉴
  onEnemyInfo(e) {
    e.cancelBubble = true;
    this.$state.showFloorInfo = false;
    this.$event.emit(toggleShowEnemyInfo);
  },
  renderSection(y, title) {
    return this.$createElement("view", {
      position: {
        x: 0.5,
        y
      },
      size: {
        width: WIDTH$1 - 1,
        height: 0.55
      },
      bgColor: PANEL.header
    }, this.$createElement("view", {
      text: title,
      position: {
        x: 0.25,
        y: 0
      },
      size: {
        width: WIDTH$1 - 1.5,
        height: 0.55
      },
      style: {
        font: SECTION_FONT,
        textAlign: "left",
        fillStyle: PANEL.gold
      }
    }));
  },
  renderStat(y, label, value) {
    return this.$createElement("view", {
      position: {
        x: 0.5,
        y
      },
      size: {
        width: WIDTH$1 - 1,
        height: 0.58
      }
    }, this.$createElement("view", {
      text: label,
      position: {
        x: 0.25,
        y: 0
      },
      size: {
        width: 5,
        height: 0.58
      },
      style: {
        font: SECTION_FONT,
        textAlign: "left",
        fillStyle: PANEL.text
      }
    }), this.$createElement("view", {
      text: String(value)
      // textAlign:right 以 position.x 为文字右边缘
      ,
      position: {
        x: WIDTH$1 - 1,
        y: 0
      },
      size: {
        width: 6,
        height: 0.58
      },
      style: {
        font: BUTTON_FONT,
        textAlign: "right",
        fillStyle: PANEL.gold
      }
    }));
  },
  renderHint(y, text) {
    return this.$createElement("view", {
      text: text,
      position: {
        x: 0.75,
        y
      },
      size: {
        width: WIDTH$1 - 1.5,
        height: 0.55
      },
      style: {
        font: SECTION_FONT,
        textAlign: "left",
        fillStyle: PANEL.text
      }
    });
  },
  render() {
    this.ensureShopData();
    const {
      mapId,
      save
    } = this.$state;
    const maps = this.$loader.getResource("maps");
    const map = maps[mapId] || {};
    const mapping = this.$loader.getResource("mapping");
    const shops = this.$loader.getResource("shops") || {};
    const pos = save && save.position || {
      x: 0,
      y: 0
    };
    const monsters = countTypes(map, mapping, "enemys");
    const items = countTypes(map, mapping, "items");
    const floorNo = Number((String(map.name || "").match(/\d+/) || [])[0] || 0);
    const localShops = (save.shops || []).map(id => shops[id] && shops[id].title).filter(title => title && title.indexOf(floorNo + "楼") === 0);
    const hint1 = monsters ? `本层怪物 ${monsters} 种，点右侧「洞察」可查看战斗损耗。` : "本层没有怪物，可以安心探索。";
    const hint2 = "出发前备好钥匙与补给，注意别被怪物堵住退路。";
    return this.$createElement("view", {
      position: {
        x: this.$config.screen.width / 2,
        y: this.$config.screen.height / 2
      },
      size: {
        width: WIDTH$1,
        height: HEIGHT
      },
      align: "center",
      verticalAlign: "middle",
      bgColor: PANEL.panel,
      border: PANEL_BORDER
    }, this.$createElement("view", {
      position: {
        x: 0,
        y: 0
      },
      size: {
        width: WIDTH$1,
        height: 1
      },
      bgColor: PANEL.header
    }, this.$createElement("view", {
      text: getFloorName(mapId, map),
      position: {
        x: 0,
        y: 0
      },
      size: {
        width: WIDTH$1,
        height: 1
      },
      style: {
        font: TITLE_FONT,
        fillStyle: PANEL.gold
      }
    })), this.$createElement("view", {
      position: {
        x: 0,
        y: 1
      },
      size: {
        width: WIDTH$1,
        height: 0.04
      },
      bgColor: PANEL.divider
    }), this.renderSection(1.15, "本层情报"), this.renderStat(1.9, "地图编号", mapId || "-"), this.renderStat(2.52, "当前坐标", `(${pos.x || 0}, ${pos.y || 0})`), this.renderStat(3.14, "地图尺寸", `${map.width || "-"} × ${map.height || "-"}`), this.renderSection(3.95, "资源分布"), this.renderStat(4.7, "怪物种类", `${monsters} 种`), this.renderStat(5.32, "道具种类", `${items} 种`), this.renderStat(5.94, "本层商店", localShops.length ? localShops.join("、") : "无"), this.renderSection(6.7, "冒险提示"), this.renderHint(7.4, hint1), this.renderHint(8.0, hint2), this.$createElement("view", {
      position: {
        x: 0.5,
        y: 8.85
      },
      size: {
        width: WIDTH$1 - 1,
        height: 0.04
      },
      bgColor: PANEL.line
    }), this.$createElement("view", {
      text: "\u67E5\u770B\u602A\u7269",
      position: {
        x: 1.2,
        y: 9.2
      },
      size: {
        width: 4,
        height: 0.9
      },
      bgColor: PANEL.header,
      border: BUTTON_BORDER,
      style: {
        font: BUTTON_FONT,
        fillStyle: PANEL.text
      },
      onClick: this.onEnemyInfo
    }), this.$createElement("view", {
      text: "\u8FD4 \u56DE",
      position: {
        x: 7.8,
        y: 9.2
      },
      size: {
        width: 4,
        height: 0.9
      },
      bgColor: PANEL.goldBg,
      border: BUTTON_BORDER,
      style: {
        font: BUTTON_FONT,
        fillStyle: PANEL.gold
      },
      onClick: this.onClose
    }));
  }
};

const WIDTH = 14;
const COLS = 2;
const CARD_W = 6.15;
const COL_GAP = 0.2;
const ROW_H = 0.72;
const ICON = 0.62;
const SECTION_H = 0.55;
const SECTION_GAP = 0.22;

// 只展示真正留在身上的东西：装备（剑 + 盾牌）、特殊道具。
// 钥匙/宝石/药水/飞羽/钱袋等拾取即生效的消耗品不占物品栏。
const EQUIP_IDS = ["sword1", "sword3", "sword5", "shield1", "shield3", "shield5"];
const CATEGORIES = [{
  title: "装备",
  ids: EQUIP_IDS
}, {
  title: "特殊道具",
  // items.dat 里 type=special 的才是随身道具，含 wand0~wand2 三把灵杖。
  // 从元数据取，新增特殊道具改 dat 就会自动出现。
  pick: meta => Object.values(meta).filter(item => item.type === "special").sort((a, b) => (a.sy || 0) - (b.sy || 0))
}];
var Inventory = {
  onClose(e) {
    e.cancelBubble = true;
    this.$event.emit(toggleShowInventory);
  },
  // 每组两列排布，返回占的行数与起始 y（渲染每帧重算，获得道具后自动长高）
  layoutGroups(meta) {
    let y = 1.52;
    const groups = [];
    CATEGORIES.forEach(category => {
      const items = category.pick ? category.pick(meta) : category.ids.map(id => meta[id]).filter(Boolean);
      if (!items.length) {
        return;
      }
      const rows = Math.ceil(items.length / COLS);
      groups.push({
        title: category.title,
        items,
        y,
        rows
      });
      y += SECTION_H + 0.08 + rows * ROW_H + SECTION_GAP;
    });
    return {
      groups,
      endY: groups.length ? y - SECTION_GAP : y
    };
  },
  ownedCount(group, owned) {
    return group.items.filter(item => (owned[item.id] || 0) > 0).length;
  },
  renderItem(x, y, item, count) {
    const has = count > 0;
    return this.$createElement("view", {
      position: {
        x,
        y
      },
      size: {
        width: CARD_W,
        height: ROW_H
      },
      bgColor: has ? PANEL.stripe : PANEL.emptyBg,
      border: has ? BUTTON_BORDER : undefined
    }, this.$createElement("view", {
      image: "items",
      sposition: {
        sy: item.sy || 0
      }
      // 图集每格 32×32，显示尺寸只有 0.62 格；不指定源尺寸会只截左上角约 1/4。
      ,
      spixelRatio: {
        swidth: 1,
        sheight: 1
      },
      position: {
        x: 0.18,
        y: (ROW_H - ICON) / 2
      },
      size: {
        width: ICON,
        height: ICON
      },
      style: {
        globalAlpha: has ? 1 : 0.35
      }
    }), this.$createElement("view", {
      text: item.name,
      position: {
        x: 1.0,
        y: 0
      },
      size: {
        width: CARD_W - 2.5,
        height: ROW_H
      },
      style: {
        font: LIST_FONT,
        textAlign: "left",
        fillStyle: has ? PANEL.text : PANEL.muted
      }
    }), this.$createElement("view", {
      text: has ? `×${count}` : "—"
      // textAlign:right 以 position.x 为文字右边缘
      ,
      position: {
        x: CARD_W - 0.18,
        y: 0
      },
      size: {
        width: 1.1,
        height: ROW_H
      },
      style: {
        font: BUTTON_FONT,
        textAlign: "right",
        fillStyle: has ? PANEL.gold : PANEL.muted
      }
    }));
  },
  renderGroup(group, owned) {
    const got = this.ownedCount(group, owned);
    const children = [this.$createElement("view", {
      position: {
        x: 0.5,
        y: group.y
      },
      size: {
        width: WIDTH - 1,
        height: SECTION_H
      },
      bgColor: PANEL.header
    }, this.$createElement("view", {
      position: {
        x: 0,
        y: 0
      },
      size: {
        width: 0.09,
        height: SECTION_H
      },
      bgColor: PANEL.gold
    }), this.$createElement("view", {
      text: group.title,
      position: {
        x: 0.28,
        y: 0
      },
      size: {
        width: 6,
        height: SECTION_H
      },
      style: {
        font: SECTION_FONT,
        textAlign: "left",
        fillStyle: PANEL.gold
      }
    }), this.$createElement("view", {
      text: `${got} / ${group.items.length}`,
      position: {
        x: WIDTH - 1.5,
        y: 0
      },
      size: {
        width: 1,
        height: SECTION_H
      },
      style: {
        font: SMALL_FONT,
        textAlign: "right",
        fillStyle: PANEL.muted
      }
    }))];
    group.items.forEach((item, index) => {
      const col = index % COLS;
      const row = Math.floor(index / COLS);
      children.push(this.renderItem(0.5 + col * (CARD_W + COL_GAP), group.y + SECTION_H + 0.08 + row * ROW_H, item, owned[item.id] || 0));
    });
    return children;
  },
  render() {
    const save = this.$state.save;
    const owned = save.items || {};
    const meta = this.$loader.getResource("sprites").items || {};
    const {
      groups,
      endY
    } = this.layoutGroups(meta);
    // 底部留「收藏统计 + 分隔线 + 返回按钮」，不能让道具区把按钮挤出边框。
    const height = Math.max(8, Math.min(12.6, endY + 1.75));
    const allItems = groups.reduce((all, group) => all.concat(group.items), []);
    const collected = allItems.filter(item => (owned[item.id] || 0) > 0).length;
    const countOf = title => {
      const group = groups.find(item => item.title === title);
      return group ? this.ownedCount(group, owned) : 0;
    };
    const totalOf = title => {
      const group = groups.find(item => item.title === title);
      return group ? group.items.length : 0;
    };
    return this.$createElement("view", {
      position: {
        x: this.$config.screen.width / 2,
        y: this.$config.screen.height / 2
      },
      size: {
        width: WIDTH,
        height
      },
      align: "center",
      verticalAlign: "middle",
      bgColor: PANEL.panel,
      border: PANEL_BORDER
    }, this.$createElement("view", {
      position: {
        x: 0,
        y: 0
      },
      size: {
        width: WIDTH,
        height: 1
      },
      bgColor: PANEL.header
    }, this.$createElement("view", {
      text: "\u968F\u8EAB\u7269\u54C1",
      position: {
        x: 0,
        y: 0
      },
      size: {
        width: WIDTH,
        height: 1
      },
      style: {
        font: TITLE_FONT,
        fillStyle: PANEL.gold
      }
    }), this.$createElement("view", {
      text: `金币 ${save.money || 0}`,
      position: {
        x: WIDTH - 0.4,
        y: 0
      },
      size: {
        width: 5,
        height: 1
      },
      style: {
        font: SECTION_FONT,
        textAlign: "right",
        fillStyle: PANEL.gold
      }
    })), this.$createElement("view", {
      position: {
        x: 0,
        y: 1
      },
      size: {
        width: WIDTH,
        height: 0.04
      },
      bgColor: PANEL.divider
    }), this.$createElement("view", {
      text: "\u4EC5\u663E\u793A\u88C5\u5907\u4E0E\u7279\u6B8A\u9053\u5177 \xB7 \u6D88\u8017\u54C1\u5373\u65F6\u751F\u6548\uFF0C\u4E0D\u5165\u7269\u54C1\u680F",
      position: {
        x: 0.5,
        y: 1.08
      },
      size: {
        width: WIDTH - 1,
        height: 0.38
      },
      style: {
        font: SMALL_FONT,
        textAlign: "left",
        fillStyle: PANEL.muted
      }
    }), groups.reduce((all, group) => all.concat(this.renderGroup(group, owned)), []), this.$createElement("view", {
      text: `已收藏 ${collected}/${allItems.length} 件   装备 ${countOf("装备")}/${totalOf("装备")}   特殊 ${countOf("特殊道具")}/${totalOf("特殊道具")}`,
      position: {
        x: 0.75,
        y: height - 1.45
      },
      size: {
        width: WIDTH - 1.5,
        height: 0.45
      },
      style: {
        font: SMALL_FONT,
        textAlign: "left",
        fillStyle: PANEL.muted
      }
    }), this.$createElement("view", {
      position: {
        x: 0.5,
        y: height - 0.95
      },
      size: {
        width: WIDTH - 1,
        height: 0.04
      },
      bgColor: PANEL.line
    }), this.$createElement("view", {
      text: "\u8FD4 \u56DE",
      position: {
        x: (WIDTH - 4) / 2,
        y: height - 0.9
      },
      size: {
        width: 4,
        height: 0.85
      },
      bgColor: PANEL.goldBg,
      border: BUTTON_BORDER,
      style: {
        font: BUTTON_FONT,
        fillStyle: PANEL.gold
      },
      onClick: this.onClose
    }));
  }
};

const playSound = "playSound";
var soundEvent = {
  // 地图 DSL 里的 playSound 事件把文件名放在 name 字段
  // （如 MT22 的 {"type":"playSound","name":"unlockCtrl.mp3"}），
  // 而不是 data。两种格式都兼容；默认按 se 音效目录播放。
  [playSound](data, {
    $sound
  }) {
    const evt = data && typeof data === "object" ? data : null;
    const name = evt ? evt.name || evt.data || evt.file : data;
    const type = evt && evt.type && /^(bgm|se|enemy)$/.test(evt.type) ? evt.type : "se";
    if (!name || !$sound) {
      return null;
    }
    return $sound.play(type, name);
  }
};

const getItems = "getItems";
const getItem = "getItem";
var itemEvent = {
  // 支持两种数据格式：
  //   { yellowKey: 1, blueKey: 2 }  （地图 DSL，MT0 仙子用这种）
  //   ["redKey", "redKey"] / { array: [...] }
  [getItems](dataList, mixin, next) {
    if (dataList && !Array.isArray(dataList) && !dataList.array) {
      const items = mixin.$state.save.items || (mixin.$state.save.items = {});
      Object.entries(dataList).forEach(([name, count]) => {
        items[name] = (items[name] || 0) + (Number(count) || 1);
      });
    } else {
      const list = dataList && dataList.array || dataList || [];
      list.forEach(item => this.emit(getItem, item));
    }
    next && next();
  },
  // data 可以是字符串（道具名），也可以是 { 名称: 数量 } 单键对象
  [getItem](data, {
    $state
  }, next) {
    const items = $state.save.items || ($state.save.items = {});
    if (data && typeof data === "object" && !Array.isArray(data)) {
      Object.entries(data).forEach(([name, count]) => {
        items[name] = (items[name] || 0) + (Number(count) || 1);
      });
    } else {
      items[data] = (items[data] || 0) + 1;
    }
    next && next();
  }
};

var index = {
  onCreate() {
    this.$event.registry(commonEvent, motaEvent, soundEvent, itemEvent);

    // 地图图块注册表：EventBlock 挂载/销毁时登记，供点按交互复用事件逻辑
    this.$state.blockRegistry = Object.create(null);
    this.$event.on("registerBlock", ({
      key,
      block
    }) => {
      this.$state.blockRegistry[key] = block;
    });
    this.$event.on("unregisterBlock", key => {
      delete this.$state.blockRegistry[key];
    });
  },
  renderWindow() {
    const {
      $state
    } = this;
    const {
      mapId
    } = $state;
    const map = this.$loader.getResource("maps")[mapId];
    if (map) {
      const {
        text,
        movie
      } = map;
      if (text) {
        return this.$createElement(ScrollText, null);
      } else if (movie) {
        return this.$createElement(Movie, null);
      } else {
        // key 带递增 epoch：换层（包括同层重进）时强制重建 Window→Floor 子树，
        // 否则 diff 复用实例，Floor.onCreate 不重跑，mapJSON/mapTerrainsData 停留在上一层。
        return this.$createElement(Window, {
          key: `${mapId}:${$state.mapEpoch || 0}`
        });
      }
    } else {
      return this.$createElement(Title, null);
    }
  },
  renderModal() {
    const {
      $state
    } = this;
    const {
      shopId,
      showShopList,
      showEnemyInfo,
      showCompass,
      showBattle,
      showConfig,
      showSaveSlots,
      showLoadSlots,
      showAbout,
      showFloorInfo,
      showInventory
    } = $state || {};
    return this.$createElement("view", null, this.$createElement(Modal, {
      show: showEnemyInfo,
      onClose: () => $state.showEnemyInfo = false
    }, this.$createElement(EnemyInfo, null)), this.$createElement(Modal, {
      show: showCompass,
      onClose: () => $state.showCompass = false
    }, this.$createElement(Compass, null)), this.$createElement(Modal, {
      show: showShopList,
      onClose: () => $state.showShopList = false
    }, this.$createElement(ShopList, null)), this.$createElement(Modal, {
      show: shopId,
      onClose: () => this.$event.emit("closeShop")
    }, this.$createElement(Shop, {
      shopId: shopId
    })), this.$createElement(Modal, {
      show: showConfig,
      onClose: () => $state.showConfig = false
    }, this.$createElement(Config, null)), this.$createElement(Modal, {
      show: showBattle
    }, this.$createElement(Battle, null)), this.$createElement(Modal, {
      show: showSaveSlots,
      onClose: () => $state.showSaveSlots = false
    }, this.$createElement(SaveSlots, {
      mode: "save"
    })), this.$createElement(Modal, {
      show: showLoadSlots,
      onClose: () => $state.showLoadSlots = false
    }, this.$createElement(SaveSlots, {
      mode: "load"
    })), this.$createElement(Modal, {
      show: showAbout,
      onClose: () => $state.showAbout = false
    }, this.$createElement(About, null)), this.$createElement(Modal, {
      show: showFloorInfo,
      onClose: () => $state.showFloorInfo = false
    }, this.$createElement(FloorInfo, null)), this.$createElement(Modal, {
      show: showInventory,
      onClose: () => $state.showInventory = false
    }, this.$createElement(Inventory, null)));
  },
  render() {
    const {
      $loader
    } = this;
    if ($loader.getLoading()) {
      return this.$createElement(Loading, null);
    } else {
      return this.$createElement("view", null, this.renderWindow(), this.$createElement(Talk, null), this.renderModal(), this.$createElement(Msg, null), this.$createElement(FPS, null));
    }
  }
};

export { index as default };
//# sourceMappingURL=Game.js.map
