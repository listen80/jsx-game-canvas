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
      const delta = timeStamp - this.timeStamp;
      // 单帧间隔抖动大（16ms→62fps、17ms→58fps 逐帧跳），且极小分母会
      // 算出 Infinity。用滑动平均平滑，约半秒才更新一次读数，稳定易读。
      if (delta > 0) {
        this.avgDelta = this.avgDelta ? this.avgDelta * 0.9 + delta * 0.1 : delta;
        this.sampleCount = (this.sampleCount || 0) + 1;
        if (this.sampleCount % 30 === 0 && this.avgDelta > 0) {
          this.attr.text = (1000 / this.avgDelta).toFixed() + 'fps';
        }
      }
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

// 提示存活时长与最多同屏条数。
// 用毫秒计时而非帧数：帧率变化时提示时长保持稳定。
const MSG_TTL_MS = 1800;
const MSG_MAX = 3;
const ROW_HEIGHT = 1;
var Msg = {
  onMessage(data) {
    const {
      width,
      height
    } = this.$config.screen;
    data = data + "";
    // 中文按 2 个字符宽度算，提示框随文案伸缩，避免长消息溢出。
    const boxWidth = Math.max(5, Math.ceil(calcLength(data) / 2) + 1);
    const msg = {
      message: data,
      // 记录创建时刻，渲染时按真实时间算剩余透明度
      bornAt: Date.now(),
      messageStyle: {
        width: boxWidth,
        border: BUTTON_BORDER
      }
    };
    this.messages.unshift(msg);
    // 超出上限丢掉最旧的，避免连续触发时无限堆积
    if (this.messages.length > MSG_MAX) {
      this.messages.length = MSG_MAX;
    }
    // 顶部锚点：多条时从屏幕上方依次下移，互不覆盖
    this.baseY = Math.max(0.5, height / 2 - 3);
  },
  onCreate() {
    this.messages = [];
    this.baseY = 0.5;
    this.$event.on("message", this.onMessage);
  },
  onDestroy() {
    this.$event.off("message", this.onMessage);
  },
  render() {
    const now = Date.now();
    const {
      width
    } = this.$config.screen;
    this.messages = this.messages.filter(config => now - config.bornAt < MSG_TTL_MS);
    return this.messages.map((config, index) => {
      const {
        message,
        messageStyle,
        bornAt
      } = config;
      const remain = 1 - (now - bornAt) / MSG_TTL_MS;
      // 淡入淡出：开头与结尾都偏透明，中段清晰。
      // 量化到 1/24，避免每帧改 globalAlpha 触发样式抖动；
      // alpha 不变时复用上一帧的 style 对象，减少分配。
      const alpha = Math.round(Math.max(0, Math.min(1, remain * 1.6, (1 - remain) * 6 + 0.4)) * 24) / 24;
      if (!config.$style || config.$alpha !== alpha) {
        config.$alpha = alpha;
        config.$style = {
          globalAlpha: alpha,
          font: BUTTON_FONT,
          fillStyle: PANEL.text
        };
      }
      return this.$createElement("view", {
        style: config.$style,
        align: "center",
        text: message,
        position: {
          x: width / 2,
          y: this.baseY + index * ROW_HEIGHT
        },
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

// 台词前缀「勇士：」→ 头像图源。
// npcs.png 一行一个 NPC、每行两帧横排（32px/帧），所以 sposition.sy 就是
// npcs.dat 里的行序；hero.png 是 4x4（4 朝向 x 4 帧），sy=0 为正面。
// boss.png 例外：3x3 格一帧，魔龙 sy=0、血影 sy=3，靠 scale 告诉引擎帧尺寸。
// 这份表只用于「前缀点名、但没有图块来源」的场合（过场对白、纯文字事件）；
// 地图上跟 NPC 说话时，头像直接取触发那一格的图集数据，比这里准。
const SPEAKERS = {
  勇士: {
    image: "Characters/hero.png",
    sx: 0,
    sy: 0,
    scale: 1
  },
  仙子: {
    image: "npcs",
    sx: 0,
    sy: 3,
    scale: 1
  },
  老人: {
    image: "npcs",
    sx: 0,
    sy: 0,
    scale: 1
  },
  商人: {
    image: "npcs",
    sx: 0,
    sy: 1,
    scale: 1
  },
  小偷: {
    image: "npcs",
    sx: 0,
    sy: 2,
    scale: 1
  },
  公主: {
    image: "npcs",
    sx: 0,
    sy: 6,
    scale: 1
  },
  魔法师: {
    image: "npcs",
    sx: 0,
    sy: 7,
    scale: 1
  },
  魔龙: {
    image: "boss",
    sx: 0,
    sy: 0,
    scale: 3
  },
  血影: {
    image: "boss",
    sx: 0,
    sy: 3,
    scale: 3
  }
};

// 只有人物/首领/怪物图块能当「说话的人」；石碑、宝箱、地面等触发的对话
// 不该长出一个头像。
const AVATAR_TYPES = ["npcs", "boss", "enemys"];

// npcs.dat 只有 id 列、没有 name 列（enemys.dat / boss.dat 都有中文名列），
// 而台本里的前缀写的是中文。这张表把图块 id 补成中文名，用来判断
// 「这一句是不是本格的人在说」——NPC 换了装扮、加了新面孔，只需在这里补一行。
const NPC_NAMES = {
  oldMan: "老人",
  businessMan: "商人",
  thief: "小偷",
  fairy: "仙子",
  pinkShop: "商人",
  blueShop: "商人",
  princess: "公主",
  magician: "魔法师"
};

// 触发者的中文名：enemys/boss 已有中文名（cnName），npcs 靠上面的表补。
function sourceNameOf(source) {
  if (!source || !source.name) {
    return null;
  }
  return NPC_NAMES[source.name] || source.name;
}

// 头像边长与左侧留白（单位：格）。留白是固定的：台词列不随上下交替左右跳，
// 否则每换一句文字整体横移一次，读起来晃眼。
const AVATAR_SIZE = 2.6;
const AVATAR_GUTTER = 3.05;
const LINE_HEIGHT = 1.1;
const TEXT_PAD = 0.4;

// Canvas 不自动折行。按像素实测宽度切行（楷体可能缺失，measureText 用的
// 是同一套回退字体，因此与绘制宽度一致）。
let measureCtx = null;
function textWidth(text) {
  if (!measureCtx) {
    measureCtx = document.createElement("canvas").getContext("2d");
  }
  measureCtx.font = DIALOG_FONT;
  return measureCtx.measureText(text).width;
}

// 行首禁则：标点不要被推到下一行开头，宁可让该行多溢出一个字符。
const NO_LINE_START = "，。、！？；：）」』”’,.;:!?)]}>";
function wrapText(text, maxPx) {
  const chars = Array.from(text);
  if (!chars.length) {
    return [""];
  }
  const lines = [];
  let cur = "";
  chars.forEach(ch => {
    if (!cur) {
      cur = ch;
      return;
    }
    if (textWidth(cur + ch) <= maxPx || NO_LINE_START.includes(ch)) {
      cur += ch;
      return;
    }
    lines.push(cur);
    cur = ch;
  });
  lines.push(cur);
  return lines;
}

// 取触发对话那一格的图集当头像。npcs/boss/enemys 的 data 里 sy 已经按帧尺寸
// 换算过（boss 是 3），frameScale 与之一致，所以这里原样传给 sposition/spixelRatio。
function avatarFromSource(source) {
  if (!source || !source.image || !AVATAR_TYPES.includes(source.type)) {
    return null;
  }
  return {
    image: source.image,
    sx: 0,
    sy: source.sy || 0,
    scale: source.frameScale || 1
  };
}

// 从「仙子：……」里取说话人。只认白名单 + 本次对话的触发者：
// 台词里还有「记住：」「（原版设定：」这类冒号，按正则盲取会造出不存在的说话人。
// 认不出来就沿用上一句；连上一句都没有（首句只有「……」），那就是触发者在说。
function parseSpeaker(text, prev, sourceName) {
  const first = String(text).split("\n")[0];
  const matched = /^([^：:\s]{1,6})[：:]/.exec(first);
  if (matched) {
    const name = matched[1];
    if (SPEAKERS[name] || name === sourceName) {
      return name;
    }
  }
  if (prev !== null) {
    return prev;
  }
  return sourceName || null;
}

// 整段对话一次性排好版：折行结果、每句的说话人与头像、对话框高度。
// 对话框高度取整段的最大行数，避免逐句高度不一导致框体上下跳。
function buildLayout(list, screen, source) {
  const boxWidth = screen.width - 2;
  const pixelRatio = screen.pixelRatio || 32;
  const sourceName = sourceNameOf(source);
  const sourceAvatar = avatarFromSource(source);
  let prevSpeaker = null;
  const items = list.map(raw => {
    const text = String(raw == null ? "" : raw);
    const speaker = parseSpeaker(text, prevSpeaker, sourceName);
    prevSpeaker = speaker;
    // 说话人是这一格的 NPC 本身时用图块数据（换装/新 NPC 都不用改这张表），
    // 其余（勇士、以及前缀点名的他人）走白名单。
    const avatar = speaker && sourceName === speaker ? sourceAvatar : SPEAKERS[speaker] || null;
    return {
      text,
      speaker,
      avatar
    };
  });
  const hasAvatar = items.some(item => item.avatar);
  const textX = hasAvatar ? AVATAR_GUTTER : TEXT_PAD;
  const maxPx = (boxWidth - textX - TEXT_PAD) * pixelRatio;
  let maxLines = 1;
  items.forEach(item => {
    const lines = [];
    String(item.text).split("\n").forEach(para => {
      wrapText(para, maxPx).forEach(line => lines.push(line));
    });
    item.lines = lines;
    maxLines = Math.max(maxLines, lines.length);
  });
  return {
    items,
    boxWidth,
    boxHeight: Math.max(4, 0.4 + maxLines * LINE_HEIGHT + 0.4),
    textX,
    hasAvatar
  };
}

// 人物对话：收到 talk 事件后逐句显示，点击翻页，读完后继续事件链。
// 注意事件总线回调签名是 (data, mixin, next)，不是 ($state, data, next)。
var Talk = {
  onCreate() {
    this.talks = null;
    this.index = 0;
    this.next = null;
    this.layout = null;
    // 本次对话的触发者（NPC/首领图块）；null 表示纯文字/过场对白
    this.source = null;
    this.onTalk = this.onTalk.bind(this);
    this.onClick = this.onClick.bind(this);
    this.onSkip = this.onSkip.bind(this);
    this.clearTalk = this.clearTalk.bind(this);
    this.$event.on("talk", this.onTalk);
    // 对话中途换层 / 回标题：丢弃未读完的对话与续接回调，释放 talking 冻结，
    // 否则 Floor.modalOpen() 会一直返回 true，地图永久无法移动。
    this.$event.on("gotoMap", this.clearTalk);
    this.$event.on("gotoTitle", this.clearTalk);
  },
  // 场景切换时清理对话，但必须续接完事件链：
  // MT0 仙子的顺序是 flags.fairy:-1 → talk → getItems(三把钥匙)，标志位在
  // 对话前就已落盘。若玩家对话中途点罗盘跳层，旧实现丢弃 next，getItems
  // 永不执行，而 flags.fairy 已置位无法重触发 —— 三把钥匙永久丢失，游戏软锁。
  // 先取出 next 再清空状态，避免续接里再次 gotoMap 时重入。
  clearTalk() {
    const next = this.next;
    this.talks = null;
    this.index = 0;
    this.next = null;
    this.layout = null;
    this.source = null;
    this.$state.talking = false;
    next && next();
  },
  onTalk(data, mixin, next) {
    const list = Array.isArray(data) ? data : [data];
    // 触发者由 EventBlock 放在 $state 上（事件总线的形参被 data/next 占满）。
    // 读完即清，避免下一次无来源的对白（过场）捡到上一个 NPC。
    this.source = this.$state.talkSource || null;
    this.$state.talkSource = null;
    this.talks = list;
    this.index = 0;
    this.layout = null;
    this.next = typeof next === "function" ? next : null;
    // 对话期间冻结地图移动：事件链的 next 指向触发对话的那一格，
    // 若玩家边看剧情边走开，后续 getItems/removeBlock 会在错误位置继续。
    this.$state.talking = true;
  },
  // 读完剩余对话并续接事件链。onClick 翻到最后一句与「跳过」按钮共用此收尾逻辑。
  finishTalk() {
    const next = this.next;
    this.talks = null;
    this.index = 0;
    this.next = null;
    this.layout = null;
    this.source = null;
    this.$state.talking = false;
    next && next();
  },
  onClick(e) {
    // 对话盒盖住了地图底部，点击不要冒泡到下层节点
    e && (e.cancelBubble = true);
    if (!this.talks) {
      return true;
    }
    // 翻页音效：每次点击推进台词都响一声
    this.$sound && this.$sound.play("se", "dialogue.mp3");
    this.index++;
    if (this.index >= this.talks.length) {
      this.finishTalk();
    }
    return true;
  },
  // 跳过按钮：长剧情不必逐句点击，一次读完剩余对话
  onSkip(e) {
    e && (e.cancelBubble = true);
    if (this.talks) {
      this.finishTalk();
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
  // 头像固定在框内左栏的垂直居中处。早先是按说话人上下交替（左上/左下），
  // 对话来回时头像上下跳，读着别扭；位置固定、只换人不换位更安静。
  // 坐标是相对父节点（对话框）的，不是屏幕坐标。
  renderAvatar(item, boxHeight) {
    const src = item.avatar;
    const y = (boxHeight - AVATAR_SIZE) / 2;
    return this.$createElement("view", {
      position: {
        x: 0.15,
        y
      },
      size: {
        width: AVATAR_SIZE,
        height: AVATAR_SIZE
      },
      bgColor: PANEL.panel,
      border: ACTIVE_BORDER
    }, this.$createElement("view", {
      image: src.image,
      position: {
        x: 0.06,
        y: 0.06
      },
      size: {
        width: AVATAR_SIZE - 0.12,
        height: AVATAR_SIZE - 0.12
      },
      sposition: {
        sx: src.sx,
        sy: src.sy
      },
      spixelRatio: {
        swidth: src.scale,
        sheight: src.scale
      }
    }));
  },
  render() {
    if (!this.talks || !this.talks.length) {
      return null;
    }
    const screen = this.$config.screen;
    // 排版按整段对话缓存：每帧重新 measureText 会白白拖慢渲染。
    if (!this.layout) {
      this.layout = buildLayout(this.talks, screen, this.source);
    }
    const {
      boxWidth,
      boxHeight,
      textX,
      hasAvatar
    } = this.layout;
    const item = this.layout.items[Math.min(this.index, this.layout.items.length - 1)];
    const boxY = screen.height - boxHeight - 1;
    const textWidthCells = boxWidth - textX - TEXT_PAD;
    return this.$createElement("view", {
      position: {
        x: 1,
        y: boxY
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
    }, item.lines.map((line, i) => this.$createElement("view", {
      key: i,
      text: line,
      position: {
        x: textX,
        y: TEXT_PAD + i * LINE_HEIGHT
      },
      size: {
        width: textWidthCells,
        height: 1
      },
      style: {
        font: DIALOG_FONT,
        textAlign: "left",
        fillStyle: PANEL.text
      }
    })), hasAvatar && this.$createElement("view", {
      position: {
        x: AVATAR_GUTTER - 0.15,
        y: 0.2
      },
      size: {
        width: 0.03,
        height: boxHeight - 0.4
      },
      bgColor: PANEL.line
    }), hasAvatar && item.avatar && this.renderAvatar(item, boxHeight), this.$createElement("view", {
      text: this.index < this.talks.length - 1 ? "▼" : "▼ 完成",
      position: {
        x: boxWidth - 3.1,
        y: boxHeight - 1.05
      },
      size: {
        width: 2.8,
        height: 0.9
      },
      style: {
        font: DIALOG_FONT,
        textAlign: "center",
        fillStyle: PANEL.gold
      }
    }), this.index < this.talks.length - 1 && this.$createElement("view", {
      text: "\u8DF3\u8FC7",
      position: {
        x: boxWidth - 2.7,
        y: 0.14
      },
      size: {
        width: 2.4,
        height: 0.95
      },
      bgColor: PANEL.header,
      border: BUTTON_BORDER,
      style: {
        font: DIALOG_FONT,
        textAlign: "center",
        fillStyle: PANEL.gold
      },
      onClick: this.onSkip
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

// 属性字符串 DSL 的取值解析。
// 默认是「加减量」（hero.atk:3 = 攻击 +3）。
// 以 * 开头的是「倍数」（hero.hp:*2 = 当前生命 ×2，hero.atk:*4/3 = 攻击 ×4/3），
// 用于原版里按比例成长的两个道具：圣水（生命翻倍）、十字架（生命与攻防各 +1/3）。
// 倍数项在 setSave 里取整应用，不参与 checkSave 的条件判断。
const parseValue = raw => {
  const text = String(raw === undefined || raw === null ? '' : raw).trim();
  if (!text.startsWith('*')) {
    return Number(text) || 0;
  }
  const body = text.slice(1);
  const [num, den] = body.split('/');
  const ratio = (Number(num) || 0) / (den === undefined ? 1 : Number(den) || 1);
  return {
    mul: ratio
  };
};
function convertPropertyStr(str) {
  const o = {};
  String(str || '').split('&').forEach(str => {
    const arr = str.split('.');
    if (arr.length === 1) {
      arr.unshift('');
    }
    const [context, propertyStr] = arr;
    // 同一 context 出现多段时（如 hero.exp:-100&hero.lv:1）不能重建对象，
    // 否则前一段的字段被静默覆盖，扣经验等效果丢失。
    o[context] = o[context] || {};
    propertyStr.split(';').forEach(v => {
      const [key, value] = v.split(':');
      o[context][key] = parseValue(value);
    });
  });
  return o;
}

// 是否是倍数项（setSave / describeProperty 共用判定）
const isMultiply = value => !!value && typeof value === 'object' && typeof value.mul === 'number';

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

// 24 层早期拆成 MT24 / MT24s 两张地图（魔龙 / 血影），现在只有一张 MT24，
// Boss 由地图事件按 flags.sealOpen 二选一。旧存档若还指向已删除的 MT24s，
// maps[mapId] 查不到会让画面退回标题页，读档时顺手归一。
const LEGACY_MAP_IDS = {
  MT24s: 'MT24'
};
const normalizeSave = save => {
  if (save && LEGACY_MAP_IDS[save.mapId]) {
    save.mapId = LEGACY_MAP_IDS[save.mapId];
  }
  return save;
};
function saveGame$1(save) {
  return setStorage('game', save);
}
function loadGame$1() {
  return normalizeSave(getStorage('game'));
}

// 设置是全局偏好，不随任何存档走：在 A 档调好的速度/音效，读 B 档或开新游戏
// 都应保留。config.save.settings 只作默认值模板，用户的改动存独立键。
const SETTINGS_KEY = 'gameSettings';
function loadSettings(defaults) {
  const stored = getStorage(SETTINGS_KEY);
  return Object.assign({}, defaults, stored && typeof stored === 'object' ? stored : {});
}
function saveSettings(settings) {
  return setStorage(SETTINGS_KEY, settings);
}

// 六个独立存档位。保留上面的 game 键作为「继续」用的最近存档镜像，
// 旧存档/旧流程不受影响。
const SLOT_KEY = 'gameSlots';
const SLOT_COUNT = 6;

// 内存镜像：getStorage 每次都 JSON.parse 整包槽位，快速战斗/连开连关
// 存档面板时会反复解析。读走缓存、写同时更新缓存并推迟落盘。
let slotsCache = null;
let slotsWriteTimer = null;
function readSlots() {
  if (slotsCache) {
    return slotsCache;
  }
  slotsCache = getStorage(SLOT_KEY) || {};
  return slotsCache;
}
function flushSlots() {
  if (slotsWriteTimer) {
    clearTimeout(slotsWriteTimer);
    slotsWriteTimer = null;
  }
  if (slotsCache) {
    setStorage(SLOT_KEY, slotsCache);
  }
}

// 落盘推迟约 120ms：战斗/开门的自动存档不该把 JSON.stringify 卡在动作帧。
// 页面隐藏/关闭前强制 flush。
function scheduleSlotsWrite() {
  if (slotsWriteTimer) {
    clearTimeout(slotsWriteTimer);
  }
  slotsWriteTimer = setTimeout(flushSlots, 120);
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushSlots();
    }
  });
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', flushSlots);
  }
}

// 只认结构完整的槽位：旧版本/手工改过的 localStorage 可能留下 { savedAt } 之类
// 缺 save 的残片，直接渲染会在 SaveSlots 读 data.mapId 时抛异常并停掉渲染循环。
const validSlot = slot => slot && slot.save && typeof slot.save === 'object' ? Object.assign(slot, {
  save: normalizeSave(slot.save)
}) : null;
function listSlots() {
  const raw = readSlots();
  return Array.from({
    length: SLOT_COUNT
  }, (_, index) => validSlot(raw[index]));
}
function saveSlot(index, data, shot) {
  const raw = readSlots();
  raw[index] = {
    save: clone(data),
    shot: shot || null,
    savedAt: Date.now()
  };
  scheduleSlotsWrite();
  return raw[index];
}
function loadSlot(index) {
  const raw = readSlots();
  return validSlot(raw[index]);
}

// 自动存档：战斗开始/开门/换层等"有代价的不可逆操作"前自动快照，
// 占用第 6 存档位（手动存档只剩 1-5 位），读档弹窗里可随时取回。
const AUTO_SLOT_INDEX = SLOT_COUNT - 1;
function saveAuto(save) {
  return saveSlot(AUTO_SLOT_INDEX, save);
}
function clearSlot(index) {
  const raw = readSlots();
  delete raw[index];
  scheduleSlotsWrite();
}

// 是否有任何可用存档：「最近存档」镜像或 6 个槽位任一非空。
// 标题页据此决定默认高亮「开始」还是「继续」，每帧都会问一次，
// 所以这里只做轻量检查：走内存缓存，不每帧 JSON.parse。
function hasAnySave() {
  try {
    if (localStorage.getItem('game')) {
      return true;
    }
    const raw = readSlots();
    return Object.keys(raw).some(key => validSlot(raw[key]));
  } catch (e) {
    return false;
  }
}

// 最近写入的槽位（按 savedAt 取最新），用于镜像缺失时「继续」的兜底。
function latestSlot() {
  const raw = readSlots();
  let best = null;
  Object.keys(raw).forEach(key => {
    const slot = validSlot(raw[key]);
    if (slot && (!best || (slot.savedAt || 0) > (best.savedAt || 0))) {
      best = slot;
    }
  });
  return best;
}

// ===== 导出 / 导入（跨设备备份与分享）=====

// 导出全部进度：最近存档镜像 + 6 个手动槽位，一个 JSON 打包。
function exportSave() {
  // 先落盘，保证导出包包含尚未写入 localStorage 的最新槽位
  flushSlots();
  return {
    version: 1,
    exportedAt: Date.now(),
    game: loadGame$1() || null,
    slots: readSlots()
  };
}

// 导入：接受两种格式——
//   1. exportSave 的完整包 { game, slots }
//   2. 单份存档对象（有 hero/mapId 的 save），写入最近存档镜像
// 返回 null 表示成功，否则返回错误文案。
function importSave(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return '内容不是有效的 JSON 对象';
  }
  if (data.hero && data.mapId) {
    setStorage('game', data);
    return null;
  }
  if (data.game !== undefined || data.slots !== undefined) {
    if (data.slots !== undefined) {
      if (typeof data.slots !== 'object' || Array.isArray(data.slots)) {
        return 'slots 字段格式不正确';
      }
      slotsCache = data.slots;
      setStorage(SLOT_KEY, data.slots);
    }
    if (data.game !== undefined) {
      if (data.game !== null && typeof data.game !== 'object') {
        return 'game 字段格式不正确';
      }
      setStorage('game', data.game);
    }
    return null;
  }
  return '无法识别的存档格式（需要完整导出包或单份存档）';
}
const setSave$1 = ($state, data, next) => {
  Object.entries(data).forEach(([context, keyValues]) => {
    // 缺失的命名空间就地建对象：首次写 flags.*（封印、通关标记）时
    // $state.save[context] 还是 undefined，原写法 saveData[key] 会直接抛错
    const saveData = context ? $state.save[context] || ($state.save[context] = {}) : $state.save;
    Object.entries(keyValues).forEach(([key, value]) => {
      // 倍数项（hero.hp:*2）：按当前值放大后取整，不是累加。
      // 原版圣水「当前生命翻倍」、十字架「生命与攻防各 +1/3」都是比例型，
      // 用累加语义无法表达，且加成必须吃「交道具那一刻」的实时数值。
      if (isMultiply(value)) {
        saveData[key] = Math.floor((Number(saveData[key]) || 0) * value.mul);
        return;
      }
      saveData[key] = (saveData[key] || 0) + value;
    });
  });
  next && next();
};

// 限时条件：DSL 里写 timeLimit:N（单位秒），语义是「开局至今不超过 N 秒」。
// 这是纯判定用的伪字段，不落在 save 里，也不参与 setSave——否则会写进存档
// 并在下次读档后残留一个毫无意义的数值。
const TIME_LIMIT_KEY = "timeLimit";

// 游戏时长（秒）。以 stats.startedAt 为起点：开局写入、读档沿用存档里的值，
// 所以读档不能用来规避限时。缺失 startedAt（极旧存档）按 0 处理。
const elapsedSeconds = $state => {
  const stats = $state.save && $state.save.stats || {};
  if (!stats.startedAt) {
    return 0;
  }
  return Math.max(0, (Date.now() - stats.startedAt) / 1000);
};
const checkSave$1 = ($state, data) => {
  return Object.entries(data).every(([context, keyValues]) => {
    const entries = Object.entries(keyValues);
    // timeLimit 没有命名空间（形如 timeLimit:1500，context 为空串）。
    // 超时直接判不满足，其余字段继续按「够扣」语义检查。
    const limit = context === "" ? entries.find(([key]) => key === TIME_LIMIT_KEY) : null;
    if (limit && elapsedSeconds($state) > limit[1]) {
      return false;
    }
    const rest = limit ? entries.filter(([key]) => key !== TIME_LIMIT_KEY) : entries;
    if (!rest.length) {
      return true;
    }
    // 只读检查：命名空间不存在按空对象处理（= 全 0，视为不满足），
    // 不能因为玩家还没拿到过该类道具就抛异常中断整条事件链
    const saveData = (context ? $state.save[context] : $state.save) || {};
    return rest.every(([key, value]) => {
      // 倍数项是写操作（hero.hp:*2），不是可判定的持有量：条件里出现它
      // 没有语义，直接跳过而不是拿对象参与 >= 0 的比较
      if (isMultiply(value)) {
        return true;
      }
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
    // 出口事件链只触发一次：连点「点击继续」会重复走 loadMap/gotoTitle，
    // 造成重复换层或通关后又被拉回标题。场景只展示一次，触发后即上锁。
    if (this.fired) {
      return;
    }
    this.fired = true;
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
      // 异步事件：续接交给 handler 完成后回调。
      // 过场对白不挂在地图块上，先清掉上一次地图对话留下的触发者，
      // 否则影片里的对白会顶着上一层某个 NPC 的头像。
      if (type === "talk") {
        this.$state.talkSource = null;
      }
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

// 竖排条目的居中布局：状态栏与操作栏都用同一套算法。
// 条目高 1 格、间距 gap，整列在可用高度内垂直居中，顶底留白一致。
function centeredColumnLayout(count, screenHeight, gap = 0.2) {
  const rowsHeight = count + (count - 1) * gap;
  const usableHeight = screenHeight - 2; // 从 y=1 到底部墙 y=height-1
  const firstY = (usableHeight - rowsHeight) / 2;
  return {
    gap,
    firstY
  };
}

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
    const {
      gap,
      firstY
    } = centeredColumnLayout(STATUS_ROWS.length, this.$config.screen.height);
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
// 第23层有三条支线：南（主线，通往地下层）、西（炎之灵杖）、东（冰之灵杖）。
// 所以 MT23s 就是普通的「第23层」，MT23w/MT23e 用元素名而不是「东/西」，
// 各处（操作栏、罗盘、存档槽位、本层情报）都走这里，避免各写一份后互相漂移。
const SPECIAL_NAMES = {
  MT23s: "第23层",
  MT23w: "第23层(炎)",
  MT23e: "第23层(冰)"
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

    // 与状态栏一致：条目间留 0.2 格间隙，整列在可用高度内垂直居中。
    const {
      gap,
      firstY
    } = centeredColumnLayout(rowProperty.length, this.$config.screen.height);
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
      }), this.$createElement("view", {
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

// 纯障碍门：钢门在原版里是堵死的隔断，撞上去只该停在门前，不能踩上去。
// 特殊门（花形门）同样不该踩穿：MT2 那扇要等小偷来开，MT23s 那扇要三杖齐备。
// 早先只把黄/红/蓝门算实心，它们落到 Floor 的「/Door$/ 撞门后可进入」分支，
// 撞一下就走上去了 —— MT22 的钢门墙、MT2 的小偷门因此形同虚设。
const SOLID_TERRAINS = ["steelDoor", "specialDoor"];

// 暗墙：外观与空地相同的隐形墙。首次撞上揭示为黄墙（写入 save.revealedDarkWalls
// 永久记录，读档/换层回来仍是墙），BFS 与实心判定都把它当障碍。
const DARK_WALL = "darkWall";

// 单向箭头：进入该格必须沿箭头方向移动，离开方向不限（反向穿行被挡）。
// 图集里没有箭头图素，渲染用文字符号（ARROW_GLYPHS）代替。
const ARROW_DIRS = {
  arrowUp: [0, -1],
  arrowDown: [0, 1],
  arrowLeft: [-1, 0],
  arrowRight: [1, 0]
};
const ARROW_GLYPHS = {
  arrowUp: "↑",
  arrowDown: "↓",
  arrowLeft: "←",
  arrowRight: "→"
};
const isDarkWallBlock = block => !!(block && block.data && block.data.type === "terrains" && block.data.name === DARK_WALL);
const arrowDirOf = block => {
  const d = block && block.data;
  return d && d.type === "terrains" && ARROW_DIRS[d.name] ? ARROW_DIRS[d.name] : null;
};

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
  if (type === "terrains" && (KEY_DOORS.includes(name) || SOLID_TERRAINS.includes(name))) {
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
  const record = $state.save.failedMonsters?.[key];
  if (!record) {
    return false;
  }
  // 战败标记不是永久的：勇士成长后应当能回去挑战。
  // 原实现永久禁打，若在 MT21 打主线 Boss 吸血鬼战败，升满级也回不去，
  // 主线 MT21→MT_END 会被彻底卡死，与「送回序章刷怪升级」的设计矛盾。
  const hero = $state.save.hero || {};
  const snap = record.hero;
  if (!snap) {
    // 旧存档没有战败时的属性快照：宽松处理，允许重试，避免历史脏数据软锁。
    delete $state.save.failedMonsters[key];
    return false;
  }
  const grew = ["atk", "def", "lv"].some(k => (Number(hero[k]) || 0) > (Number(snap[k]) || 0));
  if (grew) {
    delete $state.save.failedMonsters[key];
    return false;
  }
  return true;
}
function markBattleFailed($state, key, name) {
  if (!key || !$state || !$state.save) {
    return;
  }
  if (!$state.save.failedMonsters) {
    $state.save.failedMonsters = {};
  }
  const hero = $state.save.hero || {};
  $state.save.failedMonsters[key] = {
    name: name || "",
    at: Date.now(),
    // 记录战败时的战力快照；isBattleFailed 检测成长后自动解除禁打。
    // 只用 atk/def/lv：战败时 hp 已被扣到 0，不能作为成长基准。
    hero: {
      atk: Number(hero.atk) || 0,
      def: Number(hero.def) || 0,
      lv: Number(hero.lv) || 0
    }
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

// 怪物特殊属性：原版《魔塔24层》的「战前附加伤害」。special 列编码 (类型,参数)：
// "22,N" → 战斗开始时固定扣 N 点生命（麻衣法师 100 / 红衣法师 300）
// "11,N" → 战斗开始时扣当前生命的 N 分之一（白衣武士 1/4、灵法师 1/3）
// 附加伤害无视防御，这就是攻略里「白衣武士和灵法师一定要血少时杀」的由来。
function getOpeningDamage(hero, enemy) {
  const raw = String((enemy && enemy.special) ?? "");
  if (!raw) {
    return 0;
  }
  const [type, param] = raw.split(",").map(v => Number(v));
  const heroHp = Number(hero && hero.hp) || 0;
  if (type === 22) {
    return Math.max(0, param || 0);
  }
  if (type === 11 && param > 0) {
    return Math.max(0, Math.floor(heroHp / param));
  }
  return 0;
}

// 特殊属性的人类可读描述（战斗面板/图鉴展示用）
function describeSpecial(enemy) {
  const raw = String((enemy && enemy.special) ?? "");
  if (!raw) {
    return "";
  }
  const [type, param] = raw.split(",").map(Number);
  if (type === 22) {
    return `战前扣血${param}`;
  }
  if (type === 11 && param > 0) {
    return `战前扣血1/${param}`;
  }
  return "";
}

// 预估一场战斗的胜负与耗血。战斗规则和 Battle.calc() 一致：勇士先手、
// 双方交替出手，杀死怪物需要 N=ceil(hp/伤害) 刀，怪物只反击 N-1 次。
// 有特殊属性的怪物战斗开始时先吃一次「战前附加伤害」（无视防御），
// 总损失 = 附加伤害 + 反击伤害，两者任一吃不住都算打不过。
function predictBattle(hero, enemy) {
  const heroHp = Number(hero?.hp) || 0;
  const heroHit = Math.max(0, (Number(hero?.atk) || 0) - (Number(enemy?.def) || 0));
  const enemyHit = Math.max(0, (Number(enemy?.atk) || 0) - (Number(hero?.def) || 0));
  const opening = getOpeningDamage(hero, enemy);
  if (heroHit <= 0) {
    // 破不了防：即使怪物也破不了防，也是僵局而非胜利，不允许进入战斗。
    return {
      canWin: false,
      heroHit,
      enemyHit,
      hits: Infinity,
      counter: 0,
      damage: opening
    };
  }
  const hits = Math.max(0, Math.ceil((Number(enemy?.hp) || 0) / heroHit));
  const counter = Math.max(0, hits - 1);
  const damage = opening + enemyHit * counter;
  return {
    canWin: heroHp > damage,
    heroHit,
    enemyHit,
    hits,
    counter,
    damage,
    opening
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

// 属性中文名：拾取红宝石/血瓶等 update 类道具时拼「攻击+3」这类反馈。
// 与 Data/propertyNames.json 保持一致，但内联常量避免运行时加载依赖。
const PROPERTY_NAMES = {
  hero: "勇士",
  lv: "等级",
  money: "金币",
  hp: "生命",
  atk: "攻击",
  def: "防御",
  exp: "经验",
  yellowKey: "黄钥匙",
  blueKey: "蓝钥匙",
  redKey: "红钥匙",
  greenKey: "绿钥匙",
  steelKey: "钢钥匙",
  boxKey: "钥匙盒"
};

// 把 property 字符串（如 "hero.atk:3" 或 "items.yellowKey:1;blueKey:1"）
// 拼成可读的「攻击+3、黄钥匙+1」文案。
function describeProperty(property) {
  if (!property || typeof property !== "string") {
    return "";
  }
  const parsed = convertPropertyStr(property);
  const parts = [];
  Object.keys(parsed).forEach(context => {
    Object.entries(parsed[context] || {}).forEach(([key, value]) => {
      if (!value) {
        return;
      }
      const name = PROPERTY_NAMES[key] || key;
      // 倍数项（hero.hp:*2）：原版圣水/十字架按比例成长，显示成「生命×2」，
      // 不能走 +N 的文案，否则会出现「生命+1.3333」这种让人误解的数字。
      if (isMultiply(value)) {
        const ratio = Math.round(value.mul * 100) / 100;
        parts.push(`${name}×${ratio}`);
        return;
      }
      parts.push(`${name}${value > 0 ? "+" : ""}${value}`);
    });
  });
  return parts.join("、");
}

// 开门动画：animates 图集里每种门都有 4 帧（门逐渐收窄变透明）。
// 第一帧与 terrains 里的静态门像素一致，切换时没有跳变。
const DOOR_FRAME_COUNT = 4;
const DOOR_FRAME_MS = 90;

// 图集抽帧尺寸（单位：格）。绝大多数图集是 32px/格，boss.png 例外：
// 192x192 里排着 2 帧 × 2 只（魔龙/血影），每帧 96px（3x3 格）。
// 按 32px 抽 boss 帧只能切到左上角一小块，MT24 的魔龙就显示成一个红斑。
const FRAME_SCALE = {
  boss: 3
};
function transform(value, $loader) {
  const mapInfo = $loader.getResource("mapping")[value];
  const {
    type,
    name
  } = mapInfo;
  // 暗墙/单向箭头没有图集数据（sprites.terrains 里查不到，直接解构会崩）：
  // 暗墙渲染为空（隐形障碍，撞上后揭示为黄墙），箭头用文字符号绘制。
  if (type === "terrains" && (name === DARK_WALL || ARROW_DIRS[name])) {
    return {
      type,
      name,
      image: null,
      sy: 0,
      cnName: name === DARK_WALL ? "暗墙" : "单向门",
      maxTick: 1
    };
  }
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
  // 帧尺寸（格）：boss 是 3x3，其余 1x1。sy 也要按帧尺寸换算，
  // 否则第二只 boss（血影）会抽到魔龙的第一帧。
  const frameScale = FRAME_SCALE[type] || 1;
  const data = {
    ...spritesInfo,
    image: type,
    sy: (spritesInfo.sy || 0) * frameScale,
    frameScale,
    spixelRatio: {
      swidth: frameScale,
      sheight: frameScale
    },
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
    // 暗墙已揭示过的（读档/换层回来）：直接按黄墙渲染，保持可见
    if (this.data && this.data.name === DARK_WALL && this.$state.save.revealedDarkWalls?.[this.key]) {
      this.revealAsWall();
    }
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
    // 同层 gotoMap 会先重建新块、再销毁旧块；两者 key 相同。
    // 旧块若无条件 unregister，会把刚注册的新块一起删掉，导致地图可点块全丢。
    const current = this.$state.blockRegistry && this.$state.blockRegistry[this.key];
    if (current === this) {
      this.$event.emit("unregisterBlock", this.key);
    }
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
      // 对话是异步的：全部翻页读完后再继续事件链。
      // 同时把触发对话的图块交给对话盒：头像应当是「谁在跟你说话」，
      // 而不是从台词里的「名字：」前缀反推 —— 台词常常只写「……」，
      // 或者干脆没有前缀，靠前缀猜会认错人、也认不出新 NPC。
      this.$state.talkSource = this.data ? {
        type: this.data.type,
        image: this.data.image,
        sy: this.data.sy || 0,
        frameScale: this.data.frameScale || 1,
        name: this.data.cnName || this.data.name
      } : null;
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
  // 暗墙揭示：换成黄墙的图块数据（mapping 值 1），本层立即重画为可见墙。
  // 持久化由 Floor 写 save.revealedDarkWalls，EventBlock.onCreate 读取还原。
  revealAsWall() {
    this.data = transform(1, this.$loader);
    this.spriteFrames = null;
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
      // 开门消耗钥匙不可逆，扣钥匙前先写自动存档（误开错的门可从第 6 位取回）
      saveAuto(this.$state.save);
      this.$state.save.items[key]--;
      this.$sound.play("se", "door.mp3");
      this.openDoor();
      return true;
    }
    const i18n = ["黄色钥匙", "红色钥匙", "蓝色钥匙"];
    // 开门失败（缺钥匙）：与全局失败提示统一用 sell.mp3
    this.$sound && this.$sound.play("se", "sell.mp3");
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
      // 拾取音效由 getItem handler 统一发（special → constants.mp3，
      // 其余 → item.mp3），这里不再单独播，避免一次拾取响两遍。
      if (type === "normal" || type === "special") {
        // special 里带 property 的（圣水：当前生命翻倍）也要把效果写进提示，
        // 否则玩家只看到「获得圣水」，不知道生命已经变了。
        const detail = type === "special" ? describeProperty(property) : "";
        this.event = [{
          type: "message",
          data: `获得${item.name}${detail ? `（${detail}）` : ""}`
        }, {
          type: "getItem",
          data: name
        }, {
          type: "removeBlock",
          data: this.key
        }];
        this.runEvent();
      } else if (type === "update") {
        // 显示获得反馈：原实现只静默改数值，玩家不知道捡到了什么。
        const detail = describeProperty(property);
        // update 类道具（剑/盾/宝石/药水）拾取即生效，但物品栏按 save.items
        // 高亮，这里同步落账一笔持有数，否则装备栏永远 0/N 全暗。
        this.event = [{
          type: "message",
          data: `获得${item.name}${detail ? `（${detail}）` : ""}`
        }, {
          type: "setSaveByStr",
          data: property
        }, {
          type: "getItem",
          data: name
        }, {
          type: "removeBlock",
          data: this.key
        }];
        this.runEvent();
      }
      return true;
    } else if (type === "terrains") {
      // 黄/红/蓝门：撞门时先判钥匙。有钥匙就扣钥匙 + 播开门动画（门在动画
      // 播完后才消失，期间门仍然实心）；没钥匙弹提示，人物停在门前。
      if (KEY_DOORS.includes(name)) {
        return this.tryOpenDoor();
      }
      // 实心门：不带钥匙逻辑，就是一面墙。带事件链的（MT10 可撞开的钢门、
      // MT23s 校验三杖的花形门）在上面 `if (this.event)` 已处理过，
      // 走到这里说明它真的挡死了（如 MT2 等小偷来开的那扇）。
      if (SOLID_TERRAINS.includes(name)) {
        const tip = name === "specialDoor" ? "这扇门打不开，得找人帮忙" : "这扇钢门打不开";
        this.$event.emit("message", tip);
        return false;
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
      // 清掉缓存：块被拆除后若再回来（读档/同层重建），不要吐出旧 vnode
      this.$renderCache = null;
      this.$renderCacheKey = null;
      return null;
    }
    const {
      x,
      y
    } = this.props;
    // boss 图集一帧 3x3 格，其余 1x1。位置按「底部居中」锚定：
    // 魔龙站在 (6,4)，画面向上向左各撑出去，正好填满铁门内 3x3 的空地。
    const scale = this.data && this.data.frameScale || 1;
    // 暗墙/单向箭头没有图集数据：暗墙渲染为空（隐形障碍，撞上才揭示），
    // 箭头用方向符号绘制。容器保留 onClick，点击寻路照常可达。
    if (this.data && this.data.image === null) {
      const glyph = ARROW_GLYPHS[this.data.name];
      const arrowKey = `arrow:${glyph || ""}:${x}:${y}`;
      if (this.$renderCacheKey === arrowKey && this.$renderCache) {
        return this.$renderCache;
      }
      this.$renderCacheKey = arrowKey;
      const size = {
        height: scale,
        width: scale
      };
      this.$renderCache = this.$createElement("view", {
        position: {
          x,
          y
        },
        onClick: this.onClick
      }, glyph ? this.$createElement("view", {
        text: glyph,
        size: size,
        style: {
          font: TITLE_FONT,
          textAlign: 'center',
          fillStyle: '#c8a45a'
        }
      }) : this.$createElement("view", {
        size: size
      }));
      return this.$renderCache;
    }
    const failedMonster = this.data?.image === "enemys" && isBattleFailed(this.$state, this.key);
    // 开门动画中：改画 animates 图集的门帧（列 0→3，门逐渐收窄变透明）。
    // 动画结束后 doorAnim 置空，门由 removeBlock 从地图上摘掉。
    let image = this.data.image;
    let sx = (this.spriteFrames ? this.spriteFrames() : 0) * scale;
    let sy = this.data.sy;
    if (this.doorAnim) {
      const frame = Math.min(DOOR_FRAME_COUNT - 1, Math.floor((Date.now() - this.doorAnim.start) / DOOR_FRAME_MS));
      image = "animates";
      sx = frame;
      sy = this.doorAnim.sy != null ? this.doorAnim.sy : this.data.sy;
    }
    // 静态格（墙/门/道具/无动画怪）每帧 JSX 结构完全一样。缓存 vnode 直接复用，
    // 避免 150+ 格 × 每帧新建 props 对象造成的 GC 尖峰——拾取/战斗时更明显。
    const cacheKey = `${image}|${sx}|${sy}|${failedMonster ? 1 : 0}|${scale}`;
    if (this.$renderCacheKey === cacheKey && this.$renderCache) {
      return this.$renderCache;
    }
    this.$renderCacheKey = cacheKey;
    const size = {
      height: scale,
      width: scale
    };
    const anchor = {
      x: -(scale - 1) / 2,
      y: -(scale - 1)
    };
    this.$renderCache = this.$createElement("view", {
      position: {
        x,
        y
      },
      onClick: this.onClick
    }, this.$createElement("view", {
      position: anchor,
      size: size,
      image: image,
      sposition: {
        sx,
        sy
      },
      spixelRatio: this.data.spixelRatio
      // 战败过的怪物灰显，提示玩家它已不可再攻击
      ,
      style: {
        globalAlpha: failedMonster ? 0.45 : 1
      }
    }), this.enemy);
    return this.$renderCache;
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

// 同一格可以挂多套候选事件，靠 when / unless 按存档状态挑一套渲染。
// 典型用法：24 层只有一张图，交了灵杖（flags.sealOpen）出现血影，否则出现魔龙
// —— 不再为此复制一整张 MT24s。
// 条件与 if / requireFlag 共用同一套 DSL（「够扣」语义），所以写入 +1 的
// 标记要用 :−1 读取。
function eventVisible(item, $state) {
  if (!item) {
    return true;
  }
  // 没有存档上下文（数据体检、编辑器预览）时按「全都在」处理
  if (!$state || !$state.save) {
    return true;
  }
  if (item.when && !checkSaveByStr$1($state, item.when)) {
    return false;
  }
  if (item.unless && checkSaveByStr$1($state, item.unless)) {
    return false;
  }
  return true;
}

// 遍历一张地图里所有图块（地形矩阵 + 事件列表），回调收到 (value, x, y)。
// 图鉴统计与本层情报都要做这件事，抽出来避免两处各写一遍、过滤规则漂移。
// 传了 $state 就按 when / unless 过滤掉当前不存在的候选图块。
function forEachMapBlock(map, callback, $state) {
  if (!map || typeof callback !== "function") {
    return;
  }
  (map.mapTerrains || []).forEach((row, y) => {
    row.forEach((value, x) => callback(value, x, y));
  });
  (map.mapEvents || []).forEach(item => {
    if (!eventVisible(item, $state)) {
      return;
    }
    callback(item.value, item.x, item.y);
  });
}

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
      },
      // 引擎据此在这个容器内部绘制粒子与光照暗角：坐标与图块同系，
      // 且被后渲染的对话/弹窗/消息层正常遮挡（弹窗不再被压暗）。
      particleLayer: true,
      lightLayer: true
    };
    const {
      mapId
    } = this.$state;
    this.mapJSON = this.$loader.getResource("maps")[mapId];

    // 换层清掉上一层残留粒子：它们存的是上一张图的格坐标，
    // 直接带过来会在新图同一格凭空闪一下。
    if (this.$render && this.$render.particles) {
      this.$render.particles.clear();
    }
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
    // 失败/受阻统一音效：与商店"条件不足"共用 sell.mp3
    this.$sound && this.$sound.play("se", "sell.mp3");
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
  // removeBlock/markDestroyed 只写 save.mapsDestroyTerrains，不会回头改
  // mapTerrainsData 快照。若这里仍按快照出 EventBlock 节点，被拆掉的格子
  // 会每帧生成一个 vnode → render 返回 null → destroy，白做分配与 diff。
  // 统一在这里按移除记录跳过，destroy 路径与 destoryTerrains 都覆盖到。
  isDestroyedAt(x, y) {
    return !!this.mapsDestroyTerrains[this.getKey(this.$state.mapId, x, y)];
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
    return this.mapJSON.mapEvents
    // 同格候选图块（24 层的魔龙/血影）按 when / unless 二选一，
    // 当前不该出现的那套直接不建节点，否则两块图叠在一起、注册表还会互相覆盖
    .filter(item => eventVisible(item, this.$state)).filter(item => !this.mapsDestroyTerrains[this.getKey(mapId, item.x, item.y)]).slice();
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
    // 可走图缓存一份：连点寻路（快速攻击时反复点怪）不必每格重建 13×13 数组。
    const {
      mapId
    } = this.$state;
    const destroyed = this.mapsDestroyTerrains;
    const cache = this.$walkCache;
    if (!cache || cache.mapId !== mapId || cache.destroyed !== destroyed || cache.destroyedCount !== Object.keys(destroyed).length) {
      const map = this.mapTerrainsData.map((row, y) => row.map((v, x) => {
        if (v && destroyed[this.getKey(mapId, x, y)]) {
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
      this.$walkCache = {
        mapId,
        destroyed,
        destroyedCount: Object.keys(destroyed).length,
        map
      };
    }
    return findPath({
      x: pos.x,
      y: pos.y
    }, {
      x: tx,
      y: ty
    }, {
      map: this.$walkCache.map,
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
    // 单向箭头：进入该格必须沿箭头方向移动，离开方向不限（反向穿行被挡）。
    // 必须在墙判定之前（箭头名字不含 Wall，但要在实心/装饰分支前拦截）。
    const arrowDir = arrowDirOf(block);
    if (arrowDir && !wasDestroyed) {
      if (dx !== arrowDir[0] || dy !== arrowDir[1]) {
        this.tip("单向通行，只能沿箭头方向前进");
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
        this.tip("发现暗墙！");
      }
      return false;
    }
    // 墙：不可进入，弹 tips
    if (type === "terrains" && /Wall$/.test(name || "")) {
      this.tip("前面是墙，无法通过");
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
      this.tip("那里无法通行");
      return false;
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
    // 候选图块（when / unless）按存档实时重算：21 层楼梯要等击败魔王且
    // 持有心之灵杖才出现，24 层魔龙/血影随 flags.sealOpen 切换。onCreate 只
    // 拍一次快照的话，同层内状态一变（打赢、交灵杖）图块就得等重新进层才更新。
    // 一张图事件块只有几十个，逐帧过滤的开销可以忽略，key 不变时 diff 会复用实例。
    this.mapEventsData = this.getMapEventsDataX();
    return this.$createElement("view", _extends({}, this.mapContainerProps, {
      onClick: this.onClickx,
      onContextMenu: this.onContextMenu
    }), this.mapTerrainsData.map((row, y) => {
      return row.map((value, x) => {
        // 已拆除的格子直接跳过：不要为它生成 EventBlock vnode，
        // 否则每帧 create → render(null) → destroy，白白分配与 diff。
        if (!value || this.isDestroyedAt(x, y)) {
          return null;
        }
        // key 必须含 mapId：diff 按 props.key 复用实例，换层时若只按 index
        // 复用，EventBlock.onCreate 不重跑，key/value 仍是上一层的，导致楼梯/图块失效
        return this.$createElement(EventBlock, {
          key: this.getKey(this.$state.mapId, x, y),
          value: value,
          x: x,
          y: y
        });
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
    const size = {
      width: this.$config.screen.width,
      height: this.$config.screen.height
    };
    this.wrapProps = {
      size
    };
    // 静态背景单独一层并离屏缓存：整屏 pattern 不再每帧重绘。
    this.bgProps = {
      bgImage: "Background/ground.png",
      size,
      cacheKey: "window-background"
    };
  },
  render() {
    return this.$createElement("view", this.wrapProps, this.$createElement("view", this.bgProps), this.$createElement(BlueWall, null), this.$createElement(StatusBar, null), this.$createElement(OperationBar, null), this.$createElement(Floor, {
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

// 键盘控制：方向键/WASD 逐格移动，Enter/空格 朝面前交互，Esc 关闭弹窗。
// 处理器由 Game 根 view 的 onKeyDown 调用，走引擎事件派发链；不再单独挂
// window 监听，避免引擎与游戏各一套全局键盘监听。

// 方向键与 WASD（e.code），值 = [dx, dy]
const KEY_DIRS = {
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0]
};

// 朝向编码（与 Hero 图集 sy 一致）：0=下 1=左 2=右 3=上
const FACING_DIRS = [[0, 1], [-1, 0], [1, 0], [0, -1]];
const INTERACT_KEYS = {
  Enter: true,
  NumpadEnter: true,
  Space: true,
  KeyJ: true
};
const CANCEL_KEYS = {
  Escape: true,
  KeyX: true
};

// Esc/X 依次关闭的弹窗状态（后开先关，shopId 用专门事件清理）
const MODAL_FLAGS = ["showInventory", "showFloorInfo", "showAbout", "showLoadSlots", "showSaveSlots", "showConfig", "showEnemyInfo", "showCompass", "showShopList"];
function handleKeyDown(e, {
  $state,
  $event
}) {
  // 导入存档等 DOM 输入框聚焦时不抢按键
  const tag = e.target && e.target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA") {
    return;
  }
  // 输入法组合中（拼音候选未上屏）的按键不算游戏输入
  if (e.isComposing) {
    return;
  }
  // 带 Ctrl/Cmd/Alt 的是浏览器快捷键，不是游戏操作：不过滤会让 Ctrl+S
  // 触发「向下走一格」，preventDefault 还会顺手吃掉浏览器的保存/刷新。
  // Shift 不拦——Shift+方向键语义与方向键一致。
  if (e.ctrlKey || e.metaKey || e.altKey) {
    return;
  }
  const code = e.code;
  const dir = KEY_DIRS[code];
  const floor = $state.floorRef;
  if (dir) {
    // 移动：Floor 内部已互斥（弹窗/补间中直接忽略）
    e.preventDefault();
    if (floor) {
      floor.tryMove(dir[0], dir[1]);
    }
    return;
  }
  if (CANCEL_KEYS[code]) {
    // Esc/X：关最上层的弹窗；对话/战斗不响应（战斗必须结算）
    if ($state.talking || $state.showBattle) {
      return;
    }
    if ($state.shopId) {
      e.preventDefault();
      $event.emit("closeShop");
      return;
    }
    const open = MODAL_FLAGS.find(flag => $state[flag]);
    if (open) {
      e.preventDefault();
      $state[open] = false;
    }
    return;
  }
  if (INTERACT_KEYS[code]) {
    e.preventDefault();
    if (!floor || floor.modalOpen()) {
      return;
    }
    // 朝面前一格走一步：面前是 NPC/门/怪时 tryMove 会触发对应交互，
    // 空地则正常走一格（经典魔塔的"确认键"语义）
    const pos = $state.save && $state.save.position;
    const facing = FACING_DIRS[pos.sy] || [0, 1];
    floor.tryMove(facing[0], facing[1]);
  }
}

// 弹窗互斥：打开任何一个面板前先关掉其余面板（含商店），
// 避免多个 Modal 叠加导致遮罩/按钮互相吞点击。
function closeAllModals($state, $event) {
  MODAL_FLAGS.forEach(flag => {
    $state[flag] = false;
  });
  if ($state.shopId && $event) {
    $event.emit("closeShop");
  }
}

// 是否有任一面板开着（商店不计入：它由 shopId 单独表示）。
// 异步打开商店/读档时用来判断"加载期间用户是否抢先开了面板"。
function anyModalOpen($state) {
  return MODAL_FLAGS.some(flag => $state[flag]);
}

// 统一的 toggle：同一面板再次点击仍然关闭。
// 开关面板本身不发音效——constants.mp3 留给「拾取特殊道具」，
// 满屏面板开合都响会盖住拾取/战斗反馈。
function toggleModal($state, $event, flag) {
  const opening = !$state[flag];
  closeAllModals($state, $event);
  $state[flag] = opening;
  return opening;
}

// 操作栏上三项「能力」的解锁条件。
//
// 原版魔塔里洞察和罗盘都是要靠道具的，这一版也照此办：
//   洞察 ← 圣光徽（items.book，1 层 (2,11)）
//   罗盘 ← 风之罗盘（items.compass，9 层 (1,1)）
// 商店没有道具，只认「进去过」：玩家第一次打开某间店（等于跟老板搭上话）
// 才把店名记进 save.shops，列表默认空。
//
// 三者共同点：没解锁时按钮仍然显示，点下去只弹一条提示，不打开面板。

const LOCK_MESSAGES = {
  insight: "目前无法使用洞察：还没拿到圣光徽",
  compass: "目前无法使用罗盘：还没拿到风之罗盘",
  shop: "目前无法使用商店：还没和任何商人打过交道"
};

// 持有道具判定。items 里存的是数量，缺省按 0 算；
// 数量为 0 的键（用光了的药水）也视为没有。
function hasItem($state, key) {
  const items = $state.save && $state.save.items || {};
  return (Number(items[key]) || 0) > 0;
}
function hasShops($state) {
  const shops = $state.save && $state.save.shops || [];
  return Array.isArray(shops) && shops.length > 0;
}

// 旧档的 visited 里可能还记着已删除的 MT24s（24 层早期拆成两张图，
// 后来合成一张）。罗盘要是列出它，点下去会加载失败，这里按 save.js 的
// 同一张表归一。
const LEGACY_FLOORS = {
  MT24s: "MT24"
};

// 楼层排序：先按层号，23 层三条支线按 南(主线) → 东(冰) → 西(炎)。
// 非 MT 前缀的 id（旧档残留）排到最后，避免把观感交给偶然的访问顺序。
const floorOrder = id => {
  const matched = /^MT(\d+)([esw]?)$/.exec(id || "");
  if (!matched) {
    return [9999, 9, id || ""];
  }
  const suffix = {
    s: 0,
    e: 1,
    w: 2
  }[matched[2]];
  return [Number(matched[1]), suffix === undefined ? 3 : suffix, ""];
};
const compareFloors = (a, b) => {
  const left = floorOrder(a);
  const right = floorOrder(b);
  for (let i = 0; i < left.length; i++) {
    if (left[i] === right[i]) {
      continue;
    }
    return left[i] < right[i] ? -1 : 1;
  }
  return 0;
};

// 罗盘可去的楼层 = 玩家实际到过的楼层。
// stats.visited 是按访问顺序追加的，跳来跳去会很乱，这里去重后按层号重排；
// 当前层兜底并入（旧档 visited 缺失时也不至于连自己在哪都列不出来）。
function visitedFloors($state) {
  const stats = $state.save && $state.save.stats || {};
  const list = Array.isArray(stats.visited) ? stats.visited.slice() : [];
  const current = $state.mapId || $state.save && $state.save.mapId;
  if (current && !list.includes(current)) {
    list.push(current);
  }
  const seen = new Set();
  return list.map(id => LEGACY_FLOORS[id] || id).filter(id => {
    if (typeof id !== "string" || !id || seen.has(id)) {
      return false;
    }
    seen.add(id);
    return true;
  }).sort(compareFloors);
}

const toggleShowEnemyInfo = "toggleShowEnemyInfo";
const toggleShowCompass = "toggleShowCompass";
const toggleShowShopList = "toggleShowShopList";
const toggleShowConfig = "toggleShowConfig";
const toggleShowAbout = "toggleShowAbout";
const toggleShowFloorInfo = "toggleShowFloorInfo";
const toggleShowInventory = "toggleShowInventory";

// 带解锁条件的面板：没解锁时只弹提示、不打开。
// 已经开着的照常关闭——否则玩家会被自己打开的弹窗困住（按钮变成提示音）。
const toggleUnlocked = ($state, $event, flag, unlocked, message) => {
  if (!$state[flag] && !unlocked) {
    $event && $event.emit("message", message);
    return false;
  }
  return toggleModal($state, $event, flag);
};
var motaEvent = {
  // 洞察要圣光徽
  [toggleShowEnemyInfo](data, {
    $state,
    $event
  }) {
    toggleUnlocked($state, $event, "showEnemyInfo", hasItem($state, "book"), LOCK_MESSAGES.insight);
  },
  // 罗盘要风之罗盘
  [toggleShowCompass](data, {
    $state,
    $event
  }) {
    toggleUnlocked($state, $event, "showCompass", hasItem($state, "compass"), LOCK_MESSAGES.compass);
  },
  [toggleShowConfig](data, {
    $state,
    $event
  }) {
    toggleModal($state, $event, "showConfig");
  },
  // 商店要进过（对话过）任意一家店
  [toggleShowShopList](data, {
    $state,
    $event
  }) {
    toggleUnlocked($state, $event, "showShopList", hasShops($state), LOCK_MESSAGES.shop);
  },
  [toggleShowAbout](data, {
    $state,
    $event
  }) {
    toggleModal($state, $event, "showAbout");
  },
  [toggleShowFloorInfo](data, {
    $state,
    $event
  }) {
    toggleModal($state, $event, "showFloorInfo");
  },
  [toggleShowInventory](data, {
    $state,
    $event
  }) {
    toggleModal($state, $event, "showInventory");
  }
};

const getMapId = data => typeof data === "string" ? data : data && (data.mapId || data.map);

// 旧版配置里 shops 预置了全部六间店（等于没有解锁门槛）。读旧档时用它判断
// 「这份 shops 只是当年的默认值」而不是玩家真的逛过这些店。
const LEGACY_DEFAULT_SHOPS = ["moneyShop1", "moneyShop2", "expShop1", "expShop2", "keyShop1", "keyShop2"];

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
// settings 是全局偏好、不随存档走，因此从独立键恢复而非用存档里的旧值覆盖。
const applyStoredSave = ($state, $config, $sound, stored) => {
  const template = clone($config.save);
  const data = stored || {};
  $state.save = Object.assign({}, template, data);
  // 浅合并会用存档里残缺的嵌套对象整体替换模板。例如旧档 hero 只有 {hp:500}
  // 时，atk/def 丢失，战斗算出 NaN 永不结束。逐字段补齐这几个核心对象。
  ["hero", "position", "items"].forEach(key => {
    $state.save[key] = Object.assign({}, template[key] || {}, data[key] || {});
  });
  // 数组字段：坏档/旧档可能是 null 或非数组，直接用会让 Shop.ensureShop 的
  // includes/push、ShopList 的 map、Floor 的 visited 检查每帧抛错、商店白屏。
  ["shops", "floors"].forEach(key => {
    if (!Array.isArray($state.save[key])) {
      $state.save[key] = clone(template[key] || []);
    }
  });
  // 商店改成「进过的店才进列表」：旧档里的 shops 是配置模板的全量清单，
  // 原样沿用等于开局就能进任何一间店，解锁条件形同虚设。恰好等于旧默认
  // 全量时视为默认值清空，之后由 Shop.ensureShop 在真正打开某间店时补记。
  if (LEGACY_DEFAULT_SHOPS.every(id => $state.save.shops.includes(id))) {
    $state.save.shops = [];
  }
  $state.save.settings = loadSettings($config.save.settings);
  $state.save.stats = Object.assign({}, $config.save.stats, $state.save.stats);
  if (!Array.isArray($state.save.stats.visited)) {
    $state.save.stats.visited = [];
  }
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
const requireFlag = "requireFlag";
const restoreSnapshot = "restoreSnapshot";
// 自动存档点：战斗开始/开门/换层等"有代价的不可逆操作"前快照到第 6 存档位。
// 读档触发的 gotoMap 会重拍，用 skipAutoOnce 跳过这次重拍，保住快照本身
// （例如战败换层时不让战败后的状态覆盖掉开打前的自动存档）。
const snapshotAuto = $state => {
  if ($state.skipAutoOnce) {
    $state.skipAutoOnce = false;
    return;
  }
  saveAuto($state.save);
};
const battle = "battle";
const enemy = "enemy";
const closeBattle = "closeBattle";
const enemyName = enemy => enemy && (enemy.cnName || enemy.name) || "这只怪物";

// 有专属叫声资源的怪物（public/Sound/enemy/，文件名 = mapping.dat 的怪物 id）。
// 其余怪物没有录音，不存在对应文件就不播，避免无谓的 404 下载。
const ENEMY_CRIES = ["blackMagician", "brownWizard", "redWizard", "whiteKing"];

// 战斗入口共用流程：战败怪物拦截 → 打不过则提示并拒绝进入 → 快速战斗直接结算。
// 返回 false 时 EventBlock 会让主角停在原地，事件链不再往下走。
const startBattle = (emit, enemy, {
  $state,
  $sound,
  $render
}, next) => {
  const blockKey = $state.battleBlockKey;
  if (isBattleFailed($state, blockKey)) {
    // 失败/受阻统一音效：与全局失败提示共用 sell.mp3
    $sound && $sound.play("se", "sell.mp3");
    emit("message", `「${enemyName(enemy)}」曾让你战败，无法再次攻击`);
    return false;
  }
  const predict = predictBattle($state.save.hero, enemy);
  if (!predict.canWin) {
    $sound && $sound.play("se", "sell.mp3");
    const reason = predict.heroHit <= 0 ? "攻击不足以破防" : `预计损失 ${predict.damage} 点生命，你只有 ${$state.save.hero.hp} 点`;
    emit("message", `「${enemyName(enemy)}」打不过：${reason}`);
    return false;
  }

  // 能开打才播怪物叫声（enemy/<怪物名>.mp3）与挥击音；被拦截的"战斗"不响。
  // 怪物的 name 是中文显示名（如"白衣武士"），英文 id 在 id 字段（如 whiteKing）。
  const cryId = enemy && (enemy.id || enemy.name);
  if ($sound && cryId && ENEMY_CRIES.indexOf(cryId) >= 0) {
    $sound.play("enemy", `${cryId}.mp3`);
  }

  // 战斗开始前留自动存档：打输了/误触怪物，第 6 位可以取回开打前的状态
  snapshotAuto($state);
  if ($state.save.settings && $state.save.settings.quickBattle) {
    // 快速战斗不弹面板，结算后直接续接后续事件（如 removeBlock 清掉怪物格）。
    const result = settleBattle($state, enemy, blockKey);
    $sound && $sound.play("se", "attack.mp3");
    if (result.win) {
      // 记击杀：普通怪靠 removeBlock 把自身格摘掉，但守门怪的事件链只移除别的格
      // （开门），自身格仍在地图上。洞察图鉴据此判定「已死亡」。
      markBattleKilled($state, blockKey, enemyName(enemy));
      const pos = $state.save.position;
      if (pos && $render && $render.particles) {
        $render.particles.emit(pos.x, pos.y, {
          count: 14,
          color: "#ff8a3d",
          speed: 2.1,
          life: 520
        });
      }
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
    // 清理旧版「回退」功能的独立存储键（已改为第 6 存档位自动存档）
    try {
      localStorage.removeItem("gameUndo");
    } catch (e) {
      /* 隐私模式等 localStorage 不可用时忽略 */
    }
    $state.save = clone($config.save);
    // 开新游戏沿用全局设置偏好，不重置为默认
    $state.save.settings = loadSettings($config.save.settings);
    $state.save.stats.startedAt = Date.now();
    applySoundSettings($sound, $state.save.settings);
    this.emit("gotoMap", $state.save.mapId);
  },
  [endGame]() {
    // 原实现 window.close() 在浏览器里无效（脚本无法关闭非脚本打开的窗口），
    // 且全项目无调用。保留出口但改为回标题，DSL 若误用也能安全收场。
    this.emit("gotoTitle");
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
      $sound && $sound.play("se", "sell.mp3");
      this.emit("message", "没有找到存档");
      return;
    }
    applyStoredSave($state, $config, $sound, stored);
    this.emit("gotoMap", $state.save.mapId);
    // 读档音效放在 gotoMap 之后：gotoMap 一进来会 stopAll，先播会被清掉
    $sound && $sound.play("se", "load.mp3");
    const floorName = getFloorName($state.save.mapId, $state.map);
    this.emit("message", `已回到${floorName}`);
  },
  [saveGame](data, {
    $state,
    $sound
  }) {
    saveGame$1($state.save);
    // 存读档一族统一用 load.mp3（读档成功同款）
    $sound && $sound.play("se", "load.mp3");
    this.emit("message", "存档成功");
  },
  // 存档/读档弹窗：开存档前先截当前画面，避免截到弹窗遮罩。
  [toggleSaveSlots](data, {
    $state,
    $event,
    $render,
    $config
  }) {
    const opening = toggleModal($state, $event, "showSaveSlots");
    if (opening) {
      $state.saveShot = captureShot($render, $config);
    }
  },
  [toggleLoadSlots](data, {
    $state,
    $event
  }) {
    toggleModal($state, $event, "showLoadSlots");
  },
  [saveToSlot](index, {
    $state,
    $sound
  }) {
    if (!Number.isInteger(index) || index < 0 || index >= SLOT_COUNT) {
      return;
    }
    // 第 6 位是自动存档（战斗/开门/换层前自动快照），不允许手动覆盖
    if (index === AUTO_SLOT_INDEX) {
      $sound && $sound.play("se", "sell.mp3");
      this.emit("message", "存档位 6 是自动存档，系统会在战斗/开门/换层前自动更新");
      return;
    }
    try {
      saveSlot(index, $state.save, $state.saveShot);
      // 同步「继续」用的最近存档，标题页行为不变
      saveGame$1($state.save);
      $state.showSaveSlots = false;
      // 存读档一族统一用 load.mp3
      $sound && $sound.play("se", "load.mp3");
      this.emit("message", `已存入存档位 ${index + 1}`);
    } catch (error) {
      $sound && $sound.play("se", "sell.mp3");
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
    // 读档音效放在 gotoMap 之后：gotoMap 一进来会 stopAll，先播会被清掉
    $sound && $sound.play("se", "load.mp3");
    this.emit("message", `已读取存档位 ${index + 1}`);
  },
  // 录像回放的起点恢复：把录制时抓下的存档装回游戏。
  // 与玩家读档的区别是它不该覆盖第 6 位自动存档，用 skipAutoOnce 跳过；
  // gotoMap 落地后置 replayReady，回放器轮询这个标记再开始注入输入。
  [restoreSnapshot](data, {
    $state,
    $config,
    $sound
  }) {
    if (!data || !data.save || typeof data.save !== "object") {
      return false;
    }
    applyStoredSave($state, $config, $sound, data.save);
    $state.skipAutoOnce = true;
    $state.replayReady = false;
    const done = () => {
      $state.replayReady = true;
    };
    const result = this.emit("gotoMap", $state.save.mapId || data.mapId);
    if (result && typeof result.then === "function") {
      result.then(done, done);
    } else {
      done();
    }
    return true;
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
    // 换层前留自动存档：进错层/吃错本层道具，第 6 位可以取回换层前的状态。
    // 读档触发的 gotoMap 已用 skipAutoOnce 跳过，不会覆盖快照。
    snapshotAuto($state);
    // 换层先停掉上一层残留的 BGM/音效，避免新旧声音叠加。
    // 放在这里统一处理，而不是依赖各场景 onDestroy 里各自 pause：
    // Sound 的 canplay 回调异步触发，组件销毁时的 pause 可能被随后回调覆盖。
    $sound && $sound.stopAll();
    // 换层竞态：快速连续换层时，旧层请求晚到仍会把 $state.map 写成旧地图。
    // Loader 的 request token 只保护资源桶写入，调用方仍需自行丢弃过期回调。
    const token = ($state.gotoToken || 0) + 1;
    $state.gotoToken = token;
    const position = data && typeof data === "object" && data.position;
    return $loader.loadMap(mapId).then(map => {
      if (token !== $state.gotoToken) {
        return; // 已有更新的换层请求，丢弃这次晚到的旧层数据
      }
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
      // 进层音效：与 BGM 同步播，stopAll 已在上面执行过，不会被清掉
      if (map && $sound) {
        $sound.play("se", "floor.mp3");
      }
      if (position) {
        // 损坏存档里 position 可能是 null，Object.assign 会抛异常打断整条换层链。
        if (!$state.save.position || typeof $state.save.position !== "object") {
          $state.save.position = {};
        }
        Object.assign($state.save.position, position);
      }
    }).catch(() => {
      // 过期请求的失败不再打扰玩家（新层可能已成功加载）
      if (token !== $state.gotoToken) {
        return;
      }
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
    $event,
    $loader
  }) {
    // 商店本身也是模态层：打开前先关掉面板，避免商店叠在面板上。
    closeAllModals($state, $event);
    return $loader.loadShop(shopId).then(() => {
      // loadShop 是异步的。若加载期间用户抢先打开了面板，就让面板占着——
      // 否则商店会在面板之上"复活"，两个模态层互相吞点击。
      if (anyModalOpen($state)) {
        return;
      }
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
  // 有前置条件的门/入口：条件不满足时弹提示并返回 false，
  // EventBlock 据此中止事件链，Floor 的 Door 分支据此拒绝让主角踩上去。
  // data 可以是条件字符串（"flags.sealOpen:1"），也可以是
  // { check, message } 对象以自定义提示文案。
  // 用途：MT23s 的花形门必须先在第 22 层解开封印，否则直通终点就是假解锁。
  [requireFlag](data, {
    $state,
    $sound
  }) {
    const check = typeof data === "string" ? data : data && data.check;
    if (!check) {
      return true;
    }
    if (checkSaveByStr$1($state, check)) {
      return true;
    }
    $sound && $sound.play("se", "sell.mp3");
    this.emit("message", data && data.message || "这里还被封印着，暂时过不去。");
    return false;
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
    $loader,
    $sound
  }, next) {
    const sprites = $loader.getResource("sprites");
    const enemies = sprites.enemys;
    // 终局 Boss 放在 boss.dat，不在 enemys.dat；按 id 查不到时回退到 boss 桶。
    const enemyData = typeof data === "string" ? enemies[data] || sprites.boss && sprites.boss[data] : data;
    if (!enemyData) {
      next && next();
      return;
    }
    return startBattle(this.emit.bind(this), clone(enemyData), {
      $state,
      $sound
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
    $state,
    $sound
  }, next) {
    return startBattle(this.emit.bind(this), enemy, {
      $state,
      $sound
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
      render: (this.$state.save.shops || []).map((shopId, index) => this.$createElement("view", {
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
// 楼层名统一走 floorName 工具（23 层支线用「炎 / 冰」）。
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
    // 列表只含玩家到过的楼层（见 utils/unlock），没去过的层不必预取名字。
    ensureFloorNames() {
      const maps = this.$loader.getResource("maps") || {};
      visitedFloors(this.$state).forEach(id => {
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
      // 只列到过的层：罗盘是「回到去过的地方」，不是任意传送门
      const floors = visitedFloors(this.$state);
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
      }), this.renderSection(1.12, "已到过的楼层"), this.$createElement(Grid, {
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
        data: floors,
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
    // 运行中 shops 可能被外部/旧档改坏成 null，容错后再用，避免每帧抛错白屏。
    if (!Array.isArray(this.$state.save.shops)) {
      this.$state.save.shops = [];
    }
    if (!this.$state.save.shops.includes(shopId)) {
      this.$state.save.shops.push(shopId);
    }
    this.textArr = this.shopJSON.text.split(/\n/);
  },
  // 兑换音效：资源缺失或自动播放被拦截都不影响交易本身
  playSe(name) {
    try {
      this.$sound && this.$sound.play("se", name);
    } catch (e) {
      // 音效缺失不影响购买
    }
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
        this.playSe("buy.mp3");
      } else {
        this.$event.emit("message", "条件不足，无法兑换");
        this.playSe("sell.mp3");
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

    // 特殊属性（原版24F）：战斗开始时先吃一次「战前附加伤害」（无视防御）。
    // 与 predictBattle 的预估一致——入口 startBattle 已经用含附加伤害的
    // 预估拦过打不过的怪，这里理论上不会再把勇士扣死，仍保留保底判定。
    this.enemySpecial = describeSpecial(this.enemy);
    const hero = this.$state.save.hero;
    this.openingDamage = this.enemySpecial ? getOpeningDamage(hero, this.enemy) : 0;
    if (this.openingDamage > 0) {
      hero.hp -= this.openingDamage;
      if (hero.hp <= 0) {
        hero.hp = 0;
        this.lose = true;
        this.battleMsg = `战斗失败（${this.enemySpecial}扣血${this.openingDamage}）`;
      }
    }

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
    }, {
      text: '特性',
      key: 'specialText'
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
        // 战败：记录这只怪，之后禁止再次攻击（避免反复送死）。
        // 血量不能只留 1：序章没有怪可刷，1 血回序章后连低层都爬不回去，
        // 会形成软锁。给一个保底血量，让玩家能重新爬楼、刷低级怪升级。
        markBattleFailed(this.$state, blockKey, enemyName);
        const hero = this.$state.save.hero;
        hero.hp = Math.max(100, Math.floor((Number(hero.hp) || 0) / 2));
        this.$event.emit('message', '战斗失败，你被送回了序章');
        // 战败换层的 gotoMap 会在换层前重拍自动存档——那样开打前的快照就被
        // 覆盖成战败后的惨状。跳过这次重拍，第 6 位自动存档保持在开打前。
        this.$state.skipAutoOnce = true;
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
        // 本回合有攻击动作，播挥击音（无论是否破防，出手即响）
        this.$sound && this.$sound.play("se", "attack.mp3");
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
      let value = item.key === 'name' ? data.cnName || data.name || '勇士' : data[item.key];
      if (item.key === 'specialText') {
        // 特性只属于怪物一侧；勇士行留空保持左右对称
        value = data === this.enemy ? this.enemySpecial : '';
      }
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
// enemys 图集每只怪是 2 帧待机动画（sx 0/1），与 EventBlock 的 maxTick 一致。
const ENEMY_FRAMES = 2;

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
// 战斗公式统一复用 predictBattle，避免图鉴与实际战斗各算一遍而漂移。
function checkBattle(enemy, hero) {
  const predict = predictBattle(hero, enemy);
  // 破不了防：展示「-」而非数值（能破防但耗血则照常显示）。
  if (predict.heroHit <= 0) {
    return {
      value: "-",
      danger: false
    };
  }
  // predict.canWin = heroHp > damage；danger 表示这一战会耗光当前血量
  return {
    value: predict.damage,
    danger: !predict.canWin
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
    // 同格候选图块（24 层按封印状态二选一的怪）只统计当前存在的那一套
    forEachMapBlock(map, collect, this.$state);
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
    // 图标帧动画：和地图上的 EventBlock 用同一套参数（2 帧、约 130ms 切一帧），
    // 图鉴里的怪物才会动。createLoop 由引擎每帧 render 驱动，面板关闭后
    // 实例被销毁，循环自然停止，不占后台开销。
    this.spriteFrames = this.createLoop(0, ENEMY_FRAMES - 1, 1, 8);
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
    // 每帧推进一次共享帧号：表内所有图标同步呼吸，和地图上的怪物一致。
    const sx = this.spriteFrames ? this.spriteFrames() : 0;
    const pagedColumns = columns.map(col => {
      if (col.title === null) {
        return {
          ...col,
          render: ({
            rowData
          }) => this.$createElement("view", {
            image: "enemys",
            sposition: {
              sx,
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

// 录像回放：输入序列存在独立 localStorage 键，不随存档走。
// 引擎负责按帧记录/注入，这里只管按钮入口、持久化、起点快照与校验。
//
// 回放的确定性来自「同一存档 + 同一输入序列」：录制时把当时的存档一起存下来，
// 回放前自动恢复，玩家不再需要自己翻读档弹窗挑对档位（挑错了会复现出完全
// 不同的流程，看起来像录像坏了）。旧版录像（v1）没有快照，退化为手动读档。
const RECORDING_KEY = "gameRecording";

// 录制期间暂存的起点快照，stopRecording 时写进存储。
let pendingSnapshot = null;
function getStream() {
  return window.mota && window.mota.$eventStream;
}
function getState() {
  return window.mota && window.mota.$state;
}
function cloneSave(save) {
  try {
    return JSON.parse(JSON.stringify(save));
  } catch (e) {
    return null;
  }
}
function isRecording() {
  const stream = getStream();
  return !!(stream && stream.isRecording());
}
function isReplaying() {
  const stream = getStream();
  return !!(stream && stream.isReplaying());
}
function hasRecording() {
  try {
    const raw = localStorage.getItem(RECORDING_KEY);
    if (!raw) {
      return false;
    }
    const data = JSON.parse(raw);
    return !!(data && Array.isArray(data.events) && data.events.length);
  } catch (e) {
    return false;
  }
}

// 起点图块就绪后再注入输入：换层是异步加载，立刻开始回放会把按键打到旧场景。
// 用 replayReady 标记（由 restoreSnapshot 在 gotoMap 落地后置位）而不是
// 「floorRef 是否存在」——同层恢复时旧 Floor 还没销毁，存在不等于就绪。
function whenReplayReady(cb, tries = 240) {
  const state = getState();
  if (!state || state.replayReady || tries <= 0) {
    cb();
    return;
  }
  const next = () => whenReplayReady(cb, tries - 1);
  if (typeof requestAnimationFrame === "function") {
    requestAnimationFrame(next);
  } else {
    setTimeout(next, 16);
  }
}
function startRecording($event, $state) {
  const stream = getStream();
  if (!stream) {
    return;
  }
  if (stream.startRecording()) {
    const state = $state || getState();
    const save = state && state.save ? cloneSave(state.save) : null;
    pendingSnapshot = save ? {
      mapId: state.mapId || save.mapId,
      save
    } : null;
    $event.emit("message", "录像开始：接下来每一步操作都会被记录");
    if (!pendingSnapshot) {
      $event.emit("message", "（未能抓取起点存档，回放时需要手动读档到相同状态）");
    }
  }
}
function stopRecording($event) {
  const stream = getStream();
  if (!stream || !stream.isRecording()) {
    $event.emit("message", "当前没有正在进行的录像");
    return;
  }
  const events = stream.stopRecording();
  if (!events.length) {
    pendingSnapshot = null;
    $event.emit("message", "录像为空，未保存");
    return;
  }
  try {
    localStorage.setItem(RECORDING_KEY, JSON.stringify({
      v: 2,
      savedAt: Date.now(),
      snap: pendingSnapshot,
      events
    }));
    $event.emit("message", `录像已保存：${events.length} 步操作`);
  } catch (e) {
    $event.emit("message", "录像保存失败：本地存储不可用");
  }
  pendingSnapshot = null;
}
function playRecording($event) {
  const stream = getStream();
  if (!stream) {
    return;
  }
  if (stream.isRecording()) {
    $event.emit("message", "请先停止并保存当前录像");
    return;
  }
  if (stream.isReplaying()) {
    $event.emit("message", "录像正在回放中");
    return;
  }
  let data;
  try {
    data = JSON.parse(localStorage.getItem(RECORDING_KEY) || "null");
  } catch (e) {
    data = null;
  }
  const events = data && data.events;
  if (!Array.isArray(events) || !events.length || !events.every(e => e && typeof e.t === "string" && typeof e.f === "number")) {
    $event.emit("message", "没有可回放的录像");
    return;
  }
  const begin = () => {
    if (stream.startReplay(events, () => $event.emit("message", "录像回放结束"))) {
      $event.emit("message", `开始回放：${events.length} 步操作`);
    }
  };
  const snap = data && data.snap;
  if (!snap || !snap.save) {
    // v1 录像：没有起点存档，只能提示玩家自己对齐状态
    $event.emit("message", "这是旧版录像（无起点存档），请自行读档到录制时的状态");
    begin();
    return;
  }
  const state = getState();
  if (!state) {
    $event.emit("message", "游戏尚未就绪，无法回放");
    return;
  }
  // 先恢复录制起点，再等该层图块就绪，最后才注入输入
  state.replayReady = false;
  $event.emit("restoreSnapshot", snap);
  whenReplayReady(begin);
}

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
// 运行时读 save.settings，改动另存到独立 localStorage 键（不随存档走）；
// 点按钮或「返回」关闭。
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
    saveSettings(settings);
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
    const settings = this.getSettings();
    settings.stepMs = stepMs;
    saveSettings(settings);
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
    saveSettings(settings);
    this.$event.emit("message", "行走速度：" + next.label);
  },
  onRecord(e) {
    e.cancelBubble = true;
    const action = e.props?.recordAction;
    if (action === "toggle") {
      if (isRecording()) {
        stopRecording(this.$event);
      } else {
        // 带上 $state：录制时要把起点存档一起存下来，回放才能自动复原
        startRecording(this.$event, this.$state);
      }
    } else if (action === "play") {
      playRecording(this.$event);
    }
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
  renderRecordRow(y) {
    const recording = isRecording();
    const replaying = isReplaying();
    const canPlay = hasRecording() && !recording && !replaying;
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
      text: replaying ? "回放中" : recording ? "录制中" : "输入序列录像",
      position: {
        x: 0.25,
        y: 0
      },
      size: {
        width: 4.5,
        height: 0.72
      },
      style: {
        font: SECTION_FONT,
        textAlign: "left",
        fillStyle: recording ? PANEL.gold : PANEL.text
      }
    }), this.$createElement("view", {
      text: recording ? "停存" : "录制",
      recordAction: "toggle",
      position: {
        x: 5.0,
        y: 0.06
      },
      size: {
        width: 2.9,
        height: 0.6
      },
      bgColor: recording ? PANEL.goldBg : PANEL.offBg,
      border: recording ? ACTIVE_BORDER : BUTTON_BORDER,
      style: {
        font: SMALL_FONT,
        fillStyle: recording ? PANEL.gold : PANEL.text
      },
      onClick: this.onRecord
    }), this.$createElement("view", {
      text: "\u56DE\u653E",
      recordAction: "play",
      position: {
        x: 8.2,
        y: 0.06
      },
      size: {
        width: 2.4,
        height: 0.6
      },
      bgColor: canPlay ? PANEL.onBg : PANEL.offBg,
      border: BUTTON_BORDER,
      style: {
        font: SMALL_FONT,
        fillStyle: canPlay ? PANEL.on : PANEL.muted
      },
      onClick: this.onRecord
    }));
  },
  render() {
    const width = 12;
    const height = 11.6;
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
    }), this.renderSection(1.15, "声 音"), this.renderToggleRow(1.8, "背景音乐", "bgm", settings.bgm !== false), this.renderToggleRow(2.52, "音  效", "se", settings.se !== false), this.renderSection(3.34, "画 面"), this.renderToggleRow(3.99, "显示 FPS", "showFps", settings.showFps !== false), this.renderSection(4.81, "操 作"), this.renderSpeedRow(5.46, settings.stepMs), this.renderToggleRow(6.18, "作弊模式（右键瞬移）", "cheatMode", settings.cheatMode !== false), this.renderToggleRow(6.9, "快速战斗（跳过战斗面板）", "quickBattle", !!settings.quickBattle), this.renderSection(7.62, "录 像"), this.renderRecordRow(8.27), this.$createElement("view", {
      text: "\u63D0\u793A\uFF1A\u5F55\u50CF\u4F1A\u8FDE\u8D77\u70B9\u5B58\u6863\u4E00\u8D77\u4FDD\u5B58\uFF0C\u56DE\u653E\u81EA\u52A8\u4ECE\u5F55\u5236\u65F6\u7684\u72B6\u6001\u91CD\u6F14",
      position: {
        x: 0.5,
        y: 9.1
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
        y: 9.75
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
        y: 10.05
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

// 导入存档的 DOM 对话框：画布引擎没有文本输入控件，导入需要粘贴 JSON，
// 这里用浏览器原生 DOM 覆盖层实现（仅导入期间存在，确认/取消即销毁）。
function openImportDialog({
  onConfirm,
  onCancel
}) {
  const wrap = document.createElement("div");
  wrap.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;z-index:9999";
  const box = document.createElement("div");
  box.style.cssText = "background:#1e1c25;border:2px solid #c8a24a;border-radius:8px;padding:18px 20px;width:min(560px,90vw);font-family:monospace;color:#e8e2d0";
  box.innerHTML = '<div style="font-size:16px;margin-bottom:8px">导入存档</div>' + '<div style="font-size:12px;color:#9a94a8;margin-bottom:10px">粘贴导出的存档 JSON（完整导出包或单份存档均可），然后点「确认导入」。</div>';
  const area = document.createElement("textarea");
  area.style.cssText = "width:100%;height:180px;box-sizing:border-box;background:#141219;border:1px solid #55506a;color:#e8e2d0;font-size:12px;padding:8px;border-radius:4px;resize:vertical";
  area.placeholder = '{"version":1, ...}';
  box.appendChild(area);
  const err = document.createElement("div");
  err.style.cssText = "font-size:12px;color:#e06c5a;min-height:16px;margin:6px 0";
  box.appendChild(err);
  const row = document.createElement("div");
  row.style.cssText = "display:flex;gap:10px;justify-content:flex-end";
  const close = () => wrap.remove();
  const mkBtn = (text, bg, onClick) => {
    const btn = document.createElement("button");
    btn.textContent = text;
    btn.style.cssText = `padding:6px 18px;border:1px solid #c8a24a;border-radius:4px;background:${bg};color:#e8e2d0;cursor:pointer;font-size:14px`;
    btn.onclick = onClick;
    return btn;
  };
  row.appendChild(mkBtn("取消", "#3a3548", () => {
    close();
    onCancel && onCancel();
  }));
  row.appendChild(mkBtn("确认导入", "#7a5a1e", () => {
    let data = null;
    try {
      data = JSON.parse(area.value);
    } catch (e) {
      err.textContent = `JSON 解析失败：${e.message}`;
      return;
    }
    close();
    onConfirm && onConfirm(data);
  }));
  box.appendChild(row);

  // 点击遮罩不关闭，避免误触丢掉粘贴的长文本
  wrap.appendChild(box);
  document.body.appendChild(wrap);
  area.focus();
  return close;
}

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
  // 导出：镜像 + 6 槽位打包成 JSON。优先下载文件；剪贴板不可用时降级为
  // 弹出导入对话框把文本放进去方便手动复制。
  onExport(e) {
    e.cancelBubble = true;
    const json = JSON.stringify(exportSave());
    const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
    try {
      const blob = new Blob([json], {
        type: "application/json"
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `mota-save-${stamp}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
      this.$event.emit("message", "存档已导出为 JSON 文件");
    } catch (error) {
      this.$event.emit("message", "导出失败（浏览器限制了下载）");
    }
  },
  // 导入：打开 DOM 粘贴框，确认后校验并写入镜像与槽位
  onImport(e) {
    e.cancelBubble = true;
    openImportDialog({
      onConfirm: data => {
        const error = importSave(data);
        if (error) {
          this.$sound && this.$sound.play("se", "sell.mp3");
          this.$event.emit("message", `导入失败：${error}`);
          return;
        }
        this.$sound && this.$sound.play("se", "load.mp3");
        this.$event.emit("message", "导入成功（读档界面可查看槽位）");
      }
    });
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
    // 第 6 位是自动存档（战斗/开门/换层前系统自动快照），不可手动覆盖
    const isAuto = index === AUTO_SLOT_INDEX;
    const title = isAuto ? "自动存档" : `存档 ${index + 1}`;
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
      text: isAuto ? "暂无自动存档" : "空存档",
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
    const hint = mode === "save" ? "点击存档位保存当前进度（会覆盖原存档）；第 6 位为自动存档，系统自动更新" : "点击存档位读取进度";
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
      text: "\u5BFC \u51FA",
      position: {
        x: 1.2,
        y: 11.45
      },
      size: {
        width: 3.4,
        height: 0.7
      },
      bgColor: PANEL.header,
      border: BUTTON_BORDER,
      style: {
        font: BUTTON_FONT,
        fillStyle: PANEL.text
      },
      onClick: this.onExport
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
    }), this.$createElement("view", {
      text: "\u5BFC \u5165",
      position: {
        x: 13.4,
        y: 11.45
      },
      size: {
        width: 3.4,
        height: 0.7
      },
      bgColor: PANEL.header,
      border: BUTTON_BORDER,
      style: {
        font: BUTTON_FONT,
        fillStyle: PANEL.text
      },
      onClick: this.onImport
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
const HEIGHT = 11;

// 剩余图块存活判定：被 removeBlock 摘掉（destroyed）或怪物已击杀（killed）都不算。
// 情报与评分都按「这一层还剩什么」算，否则搜完一层仍显示「怪 8 种」、评分也不掉。
function makeAliveChecker(mapId, save) {
  const destroyed = save && save.mapsDestroyTerrains || {};
  const killed = save && save.killedMonsters || {};
  return (x, y) => {
    const key = getBlockKey(mapId, x, y);
    return !destroyed[key] && !killed[key];
  };
}

// 统计地图里出现过的某一类图元种类数（按 mapping.dat 的 name 去重）。
// 纯数据函数，不能用 this，也不要在里面写 JSX。
function countTypes(map, mapping, type, $state, alive) {
  const names = Object.create(null);
  const collect = (value, x, y) => {
    const info = mapping && mapping[value];
    if (info && info.type === type && alive(x, y)) {
      names[info.name] = true;
    }
  };
  // 同格候选图块按 when / unless 二选一，只统计当前存在的那套
  forEachMapBlock(map, collect, $state);
  return Object.keys(names).length;
}

// 道具价值表：越稀有越值钱。表里没有的道具走兜底值，新增道具不会崩。
const ITEM_VALUE = {
  wand0: 30,
  wand1: 30,
  wand2: 30,
  sword5: 20,
  shield5: 20,
  sword3: 12,
  shield3: 12,
  sword1: 6,
  shield1: 6,
  redJewel: 8,
  blueJewel: 8,
  redKey: 7,
  blueKey: 5,
  redPotion: 4,
  bluePotion: 6,
  holyWater: 5,
  book: 6,
  moneyPocket: 4,
  yellowKey: 3,
  pickaxe: 3,
  compass: 3,
  cross: 3,
  boxKey: 2,
  bigFly: 2
};
const DEFAULT_ITEM_VALUE = 1;

// 达到第 i 个阈值就多一颗星，最终 1~5 星
function starOf(value, thresholds) {
  let star = 1;
  thresholds.forEach(threshold => {
    if (value >= threshold) {
      star += 1;
    }
  });
  return star;
}

// 星级用实心/空心圆点：楷体没有 ★ 的字形，画出来是缺字方框
const starBar = star => "●".repeat(star) + "○".repeat(Math.max(0, 5 - star));

// 评级表：分数段 → 字母 + 颜色 + 一句评语（评语即原来的「冒险提示」）
const GRADE_TABLE = [{
  min: 90,
  grade: "S",
  color: PANEL.gold,
  comment: "肥得流油，务必搜干净再走"
}, {
  min: 75,
  grade: "A",
  color: PANEL.on,
  comment: "值得一探，该拿的都拿掉"
}, {
  min: 60,
  grade: "B",
  color: PANEL.text,
  comment: "中规中矩，别在本层恋战"
}, {
  min: 45,
  grade: "C",
  color: PANEL.muted,
  comment: "费力不讨好，量力而行"
}, {
  min: 0,
  grade: "D",
  color: PANEL.danger,
  comment: "硬骨头，别硬拼，带足补给"
}];

// 本层评分：把「剩余怪物威胁」「剩余道具价值」「剩余阻塞」折成三星，
// 再加权成一个 0~100 的分。
// 危险低 + 收益高 + 门少 → 高分，含义是「这一层清场的性价比」。
function rateFloor(map, mapping, spriteEnemys, $state, alive) {
  let threat = 0;
  let gain = 0;
  let block = 0;
  const collect = (value, x, y) => {
    const info = mapping && mapping[value];
    if (!info || !alive(x, y)) {
      return;
    }
    if (info.type === "enemys") {
      const enemy = spriteEnemys && spriteEnemys[info.name];
      // 单体威胁：血量托底，攻击更能决定打不打得起，防御再抬一点
      if (enemy) {
        threat += enemy.hp * 0.35 + enemy.atk * 2.2 + enemy.def * 1.1;
      }
    } else if (info.type === "items") {
      gain += ITEM_VALUE[info.name] || DEFAULT_ITEM_VALUE;
    } else if (info.type === "terrains") {
      if (info.name === "darkWall") {
        block += 3;
      } else if (info.name === "steelDoor") {
        block += 2;
      } else if (/Door$/.test(info.name)) {
        block += 1;
      }
    }
  };
  forEachMapBlock(map, collect, $state);
  const danger = starOf(threat, [2000, 8000, 25000, 60000]);
  const profit = starOf(gain, [10, 25, 45, 70]);
  // 通路星多 = 阻碍多，和另外两项方向相反，权重也压得最低
  const access = starOf(block, [4, 9, 15, 25]);
  const raw = 50 + (profit - 3) * 10 - (danger - 3) * 10 - (access - 3) * 5;
  const score = Math.max(5, Math.min(99, Math.round(raw)));
  const rating = GRADE_TABLE.find(row => score >= row.min) || GRADE_TABLE[GRADE_TABLE.length - 1];
  return {
    score,
    danger,
    profit,
    access,
    ...rating
  };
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
  // 评分主行：大号分数 + 评级方框 + 难度星，下接收益/通路与评语
  renderRating(rating) {
    return this.$createElement("view", {
      position: {
        x: 0.5,
        y: 1.8
      },
      size: {
        width: WIDTH$1 - 1,
        height: 1.05
      }
    }, this.$createElement("view", {
      text: String(rating.score)
      // textAlign:right 时 position.x 就是文字右边缘，size 不参与定位
      ,
      position: {
        x: 1.7,
        y: 0
      },
      size: {
        width: 1.5,
        height: 1.15
      },
      style: {
        font: HUD_FONT,
        textAlign: "right",
        textBaseline: "middle",
        fillStyle: PANEL.gold
      }
    }), this.$createElement("view", {
      text: "\u5206",
      position: {
        x: 1.82,
        y: 0.25
      },
      size: {
        width: 0.6,
        height: 0.6
      },
      style: {
        font: SMALL_FONT,
        textAlign: "left",
        textBaseline: "middle",
        fillStyle: PANEL.muted
      }
    }), this.$createElement("view", {
      position: {
        x: 2.55,
        y: 0.15
      },
      size: {
        width: 1.1,
        height: 0.85
      },
      bgColor: PANEL.goldBg,
      border: ACTIVE_BORDER
    }, this.$createElement("view", {
      text: rating.grade,
      size: {
        width: 1.1,
        height: 0.85
      },
      style: {
        font: DIALOG_FONT,
        textBaseline: "middle",
        fillStyle: rating.color
      }
    })), this.$createElement("view", {
      text: `难度 ${starBar(rating.danger)}`,
      position: {
        x: 4,
        y: 0.15
      },
      size: {
        width: 8,
        height: 0.85
      },
      style: {
        font: SECTION_FONT,
        textAlign: "left",
        textBaseline: "middle",
        fillStyle: PANEL.text
      }
    }));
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
    const spriteEnemys = (this.$loader.getResource("sprites") || {}).enemys;
    const shops = this.$loader.getResource("shops") || {};
    const pos = save && save.position || {
      x: 0,
      y: 0
    };
    const alive = makeAliveChecker(mapId, save);
    const monsters = countTypes(map, mapping, "enemys", this.$state, alive);
    const items = countTypes(map, mapping, "items", this.$state, alive);
    const floorNo = Number((String(map.name || "").match(/\d+/) || [])[0] || 0);
    const localShops = (save.shops || []).map(id => shops[id] && shops[id].title).filter(title => title && title.indexOf(floorNo + "楼") === 0);
    const rating = rateFloor(map, mapping, spriteEnemys, this.$state, alive);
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
    }), this.renderSection(1.15, "本层评分"), this.$createElement("view", {
      text: "\u6309\u5269\u4F59\u602A\u7269 / \u9053\u5177 / \u95E8\u8BC4\u4F30",
      position: {
        x: WIDTH$1 - 1.2,
        y: 1.15
      },
      size: {
        width: 6,
        height: 0.55
      },
      style: {
        font: SMALL_FONT,
        textAlign: "right",
        fillStyle: PANEL.muted
      }
    }), this.renderRating(rating), this.$createElement("view", {
      position: {
        x: 0.5,
        y: 2.9
      },
      size: {
        width: WIDTH$1 - 1,
        height: 0.58
      }
    }, this.$createElement("view", {
      text: `收益 ${starBar(rating.profit)}`,
      position: {
        x: 0.35,
        y: 0
      },
      size: {
        width: 5.2,
        height: 0.6
      },
      style: {
        font: SECTION_FONT,
        textAlign: "left",
        fillStyle: PANEL.text
      }
    }), this.$createElement("view", {
      text: `通路 ${starBar(rating.access)}`,
      position: {
        x: 5.9,
        y: 0
      },
      size: {
        width: 5.2,
        height: 0.6
      },
      style: {
        font: SECTION_FONT,
        textAlign: "left",
        fillStyle: PANEL.text
      }
    })), this.$createElement("view", {
      text: rating.comment,
      position: {
        x: 0.75,
        y: 3.58
      },
      size: {
        width: WIDTH$1 - 1.5,
        height: 0.55
      },
      style: {
        font: SECTION_FONT,
        textAlign: "left",
        fillStyle: PANEL.muted
      }
    }), this.renderSection(4.3, "本层情报"), this.renderStat(5, "地图编号", mapId || "-"), this.renderStat(5.62, "当前坐标", `(${pos.x || 0}, ${pos.y || 0})`), this.renderStat(6.24, "地图尺寸", `${map.width || "-"} × ${map.height || "-"}`), this.renderSection(6.9, "资源分布"), this.renderStat(7.6, "怪物种类", `${monsters} 种`), this.renderStat(8.22, "道具种类", `${items} 种`), this.renderStat(8.84, "本层商店", localShops.length ? localShops.join("、") : "无"), this.$createElement("view", {
      position: {
        x: 0.5,
        y: 9.55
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
        y: 9.9
      },
      size: {
        width: 4,
        height: 0.85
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
        y: 9.9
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

const WIDTH = 14;
const COLS = 2;
const CARD_W = 6.15;
const COL_GAP = 0.2;
const ROW_H = 0.72;
const ICON = 0.62;
const SECTION_H = 0.55;
const SECTION_GAP = 0.22;
// 分组带列头时，列头占的高度（「剑」「盾」两字）
const COL_LABEL_H = 0.4;

// 只展示真正留在身上的东西：装备（剑 + 盾牌）、特殊道具。
// 钥匙/宝石/药水/飞羽/钱袋等拾取即生效的消耗品不占物品栏。
// 装备按「一列剑、一列盾」固定成两列，不按持有顺序混排。
const EQUIP_COLUMNS = [{
  title: "剑",
  ids: ["sword1", "sword3", "sword5"]
}, {
  title: "盾",
  ids: ["shield1", "shield3", "shield5"]
}];
const CATEGORIES = [{
  title: "装备",
  columns: EQUIP_COLUMNS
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
  // 每组按列排布，返回占的行数与起始 y（渲染每帧重算，获得道具后自动长高）
  layoutGroups(meta) {
    let y = 1.52;
    const groups = [];
    CATEGORIES.forEach(category => {
      // 有 columns 的组：每列固定内容（剑 / 盾），列头单独占一行
      if (category.columns) {
        const columns = category.columns.map(column => ({
          title: column.title,
          items: column.ids.map(id => meta[id]).filter(Boolean)
        })).filter(column => column.items.length);
        if (!columns.length) {
          return;
        }
        const rows = Math.max(...columns.map(column => column.items.length));
        const items = columns.reduce((all, column) => all.concat(column.items), []);
        groups.push({
          title: category.title,
          items,
          y,
          rows,
          columns
        });
        y += SECTION_H + 0.08 + COL_LABEL_H + rows * ROW_H + SECTION_GAP;
        return;
      }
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
    if (group.columns) {
      // 列内竖排：左列全是剑，右列全是盾
      const startY = group.y + SECTION_H + 0.08;
      group.columns.forEach((column, colIndex) => {
        const x = 0.5 + colIndex * (CARD_W + COL_GAP);
        children.push(this.$createElement("view", {
          text: column.title,
          position: {
            x: x + 0.18,
            y: startY
          },
          size: {
            width: 3,
            height: COL_LABEL_H
          },
          style: {
            font: SMALL_FONT,
            textAlign: "left",
            fillStyle: PANEL.muted
          }
        }));
        column.items.forEach((item, row) => {
          children.push(this.renderItem(x, startY + COL_LABEL_H + row * ROW_H, item, owned[item.id] || 0));
        });
      });
      return children;
    }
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

// 拾取反馈：在主角脚边喷一小簇金色粒子，纯视觉不影响数值。
const sparkle = ($state, $render) => {
  const pos = $state && $state.save && $state.save.position;
  if (pos && $render && $render.particles) {
    $render.particles.emit(pos.x, pos.y, {
      count: 10,
      color: "#ffd54a",
      speed: 1.4
    });
  }
};

// 缺省/非法数量按 1 处理，但显式 0 必须保留（Number(0) || 1 会错误地给成 1）。
const toCount = count => {
  if (count === undefined || count === null || count === "") {
    return 1;
  }
  const n = Number(count);
  return Number.isFinite(n) ? n : 1;
};

// 拾取音效统一在这里发：items.dat 里 type=special 的（圣光徽、十字架、罗盘、
// 锄头、圣水、三把灵杖）是稀有的关键道具，用 constants.mp3；
// 其余普通/成长类（钥匙、药水、剑盾、宝石）用 item.mp3。
// 面板开关不再发音效，constants.mp3 只属于特殊道具。
const playPickupSound = ($loader, $sound, names) => {
  if (!$sound) {
    return;
  }
  const table = $loader && $loader.getResource && $loader.getResource("sprites") || {};
  const items = table.items || {};
  const special = names.some(name => items[name] && items[name].type === "special");
  $sound.play("se", special ? "constants.mp3" : "item.mp3");
};
const namesOf = data => {
  if (data && typeof data === "object" && !Array.isArray(data)) {
    return Object.keys(data);
  }
  return data ? [data] : [];
};

// special 类道具也可能带 property（原版圣水：当前生命翻倍）。
// update 类在 EventBlock 里已按 property 生效，这里只补 special，
// 否则同一次拾取会结算两遍。
const applySpecialProperty = ($state, $loader, names) => {
  const table = $loader && $loader.getResource && $loader.getResource("sprites") || {};
  const items = table.items || {};
  names.forEach(name => {
    const item = items[name];
    if (item && item.type === "special" && item.property) {
      setSaveByStr$1($state, item.property);
    }
  });
};
var itemEvent = {
  // 支持两种数据格式：
  //   { yellowKey: 1, blueKey: 2 }  （地图 DSL，MT0 仙子用这种）
  //   ["redKey", "redKey"] / { array: [...] }
  [getItems](dataList, mixin, next) {
    const {
      $state,
      $render,
      $loader,
      $sound
    } = mixin;
    if (dataList && !Array.isArray(dataList) && !dataList.array) {
      sparkle($state, $render);
      const items = $state.save.items || ($state.save.items = {});
      const names = Object.keys(dataList);
      Object.entries(dataList).forEach(([name, count]) => {
        items[name] = (items[name] || 0) + toCount(count);
      });
      applySpecialProperty($state, $loader, names);
      playPickupSound($loader, $sound, names);
    } else {
      const list = dataList && dataList.array || dataList || [];
      list.forEach(item => this.emit(getItem, item));
    }
    next && next();
  },
  // data 可以是字符串（道具名），也可以是 { 名称: 数量 } 单键对象
  [getItem](data, {
    $state,
    $render,
    $loader,
    $sound
  }, next) {
    sparkle($state, $render);
    const items = $state.save.items || ($state.save.items = {});
    if (data && typeof data === "object" && !Array.isArray(data)) {
      Object.entries(data).forEach(([name, count]) => {
        items[name] = (items[name] || 0) + toCount(count);
      });
    } else {
      items[data] = (items[data] || 0) + 1;
    }
    playPickupSound($loader, $sound, namesOf(data));
    applySpecialProperty($state, $loader, namesOf(data));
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
  // 引擎把 keydown 派发到根 view，这里统一分派游戏语义；不再单独挂 window。
  onKeyDown(e) {
    handleKeyDown(e, this);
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
      $loader,
      $config
    } = this;
    // 根 view 承接引擎派发的 onKeyDown；同时作为整屏命中区的兜底，
    // 子节点仍会后访问覆盖命中，不影响原有点击。
    const rootProps = {
      size: {
        width: $config.screen.width,
        height: $config.screen.height
      },
      onKeyDown: e => this.onKeyDown(e)
    };
    if ($loader.getLoading()) {
      this.$render.light = null;
      return this.$createElement("view", rootProps, this.$createElement(Loading, null));
    }
    const {
      $state
    } = this;
    const map = $state.mapId && $loader.getResource("maps")[$state.mapId];
    const pos = $state.save && $state.save.position;
    const view = $state.heroView || pos;
    // 光照跟随主角：x/y 是地图格坐标（和 Hero 同一套），偏移由绘制点
    // （Floor 地图容器）自己叠加，这里不再传。没有地图（标题/过场/加载）
    // 或没有地图容器时置 null，暗角只属于地图层。
    this.$render.light = map && view ? {
      x: view.x,
      y: view.y,
      radius: 4,
      darkness: 0.42
    } : null;
    return this.$createElement("view", rootProps, this.renderWindow(), this.$createElement(Talk, null), this.renderModal(), this.$createElement(Msg, null), this.$createElement(FPS, null));
  }
};

export { index as default };
//# sourceMappingURL=Game.js.map
