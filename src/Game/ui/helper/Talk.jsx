import {
  BUTTON_BORDER,
  DIALOG_FONT,
  PANEL,
  PANEL_BORDER,
} from "../modal/theme";

// 台词前缀「勇士：」→ 头像图源。
// npcs 图集一行一个 NPC、每行两帧横排（32px/帧），所以 sposition.sy 就是
// npcs.dat 里的行序；hero 是 4x4（4 朝向 x 4 帧），sy=0 为正面。
// boss 例外：3x3 格一帧，魔龙 sy=0、血影 sy=3，靠 scale 告诉引擎帧尺寸。
// 这份表只用于「前缀点名、但没有图块来源」的场合（过场对白、纯文字事件）；
// 地图上跟 NPC 说话时，头像直接取触发那一格的图集数据，比这里准。
const SPEAKERS = {
  勇士: { image: "Characters/hero", sx: 0, sy: 0, scale: 1 },
  仙子: { image: "npcs", sx: 0, sy: 3, scale: 1 },
  老人: { image: "npcs", sx: 0, sy: 0, scale: 1 },
  商人: { image: "npcs", sx: 0, sy: 1, scale: 1 },
  小偷: { image: "npcs", sx: 0, sy: 2, scale: 1 },
  公主: { image: "npcs", sx: 0, sy: 6, scale: 1 },
  魔法师: { image: "npcs", sx: 0, sy: 7, scale: 1 },
  魔龙: { image: "boss", sx: 0, sy: 0, scale: 3 },
  血影: { image: "boss", sx: 0, sy: 3, scale: 3 },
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
  magician: "魔法师",
  martialMaster: "武师",
  dancer: "舞娘",
  child: "小孩",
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
// 名字在头像上方：名字行高 + 名字与头像的间距；左栏总宽由 AVATAR_GUTTER 给出。
// 从左栏起点 0.15 到分隔竖线 2.9，整栏宽约 2.9，给台词列留出 AVATAR_GUTTER。
const NAME_HEIGHT = 0.9;
const NAME_GAP = 0.12;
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
  chars.forEach((ch) => {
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
    scale: source.frameScale || 1,
  };
}

// 从「仙子：……」里取说话人，并把前缀从台词里剥掉（名字改画到头像上方）。
// 只认白名单 + 本次对话的触发者：
// 台词里还有「记住：」「（原版设定：」这类冒号，按正则盲取会造出不存在的说话人。
// 认不出来就沿用上一句；连上一句都没有（首句只有「……」），那就是触发者在说。
function parseSpeaker(text, prev, sourceName) {
  const raw = String(text == null ? "" : text);
  const matched = /^([^：:\s]{1,6})[：:]\s*/.exec(raw);
  if (matched) {
    const name = matched[1];
    if (SPEAKERS[name] || name === sourceName) {
      return { speaker: name, body: raw.slice(matched[0].length) };
    }
  }
  // 「（……」是旁白/过场，不是谁在说话：不能沿用上一句的说话人，
  // 否则勇士刚说完一句，紧接着的旁白也顶着勇士的头像和名字。
  if (/^[（(]/.test(raw)) {
    return { speaker: null, body: raw };
  }
  return { speaker: prev !== null ? prev : sourceName || null, body: raw };
}

// 整段对话一次性排好版：折行结果、每句的说话人与头像、对话框高度。
// 对话框高度取整段的最大行数，避免逐句高度不一导致框体上下跳。
function buildLayout(list, screen, source) {
  const boxWidth = screen.width - 2;
  const pixelRatio = screen.pixelRatio || 32;
  const sourceName = sourceNameOf(source);
  const sourceAvatar = avatarFromSource(source);
  let prevSpeaker = null;
  const items = list.map((raw) => {
    const { speaker, body } = parseSpeaker(raw, prevSpeaker, sourceName);
    prevSpeaker = speaker;
    // 说话人是这一格的 NPC 本身时用图块数据（换装/新 NPC 都不用改这张表），
    // 其余（勇士、以及前缀点名的他人）走白名单。
    const avatar = speaker && sourceName === speaker
      ? sourceAvatar
      : SPEAKERS[speaker] || null;
    return { text: body, speaker, avatar };
  });

  const hasAvatar = items.some((item) => item.avatar);
  const textX = hasAvatar ? AVATAR_GUTTER : TEXT_PAD;
  const maxPx = (boxWidth - textX - TEXT_PAD) * pixelRatio;
  let maxLines = 1;
  items.forEach((item) => {
    const lines = [];
    String(item.text)
      .split("\n")
      .forEach((para) => {
        wrapText(para, maxPx).forEach((line) => lines.push(line));
      });
    item.lines = lines;
    maxLines = Math.max(maxLines, lines.length);
  });

  return {
    items,
    boxWidth,
    boxHeight: Math.max(4, 0.4 + maxLines * LINE_HEIGHT + 0.4),
    textX,
    hasAvatar,
  };
}

// 人物对话：收到 talk 事件后逐句显示，点击翻页，读完后继续事件链。
// 注意事件总线回调签名是 (data, mixin, next)，不是 ($state, data, next)。
export default {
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
    this.onContextMenu = this.onContextMenu.bind(this);
    this.clearTalk = this.clearTalk.bind(this);
    // 右键/键盘跳过要能找到本组件（键盘由根 view 的 onKeyDown 统一分派）
    this.$state.talkRef = this;
    // 「跳过整段」开关：仙子/公主这类台本由多段 talk 串成，只结束当前这段会立刻
    // 弹出下一段，看起来像点了没反应。跳过时置位，next() 里同步触发的后续对白
    // 直接吞掉不显示；其它事件（getItems/removeBlock/setSaveByStr）照常执行。
    this.skipChain = false;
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
    // 跳过态：不弹框、不冻结地图，直接把事件链往后传
    if (this.skipChain) {
      next && next();
      return;
    }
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

  // 跳过：一次读完「这一整段事件链」剩余的对白。
  // 只做 finishTalk() 的话，next() 里紧跟着的另一段 talk 会立刻弹出来——
  // 公主「你等着」+「请一定要杀死大魔王」、仙子「你醒了」+「剑被抢走了」都是
  // 多段串联，玩家会以为跳过没生效。这里置 skipChain，让链上后续对白静默通过。
  onSkip(e) {
    e && (e.cancelBubble = true);
    if (!this.talks) {
      return true;
    }
    this.skipChain = true;
    try {
      this.finishTalk();
    } finally {
      this.skipChain = false;
    }
    return true;
  },

  // 对话盒上右键 = 跳过整段（与「跳过」按钮等价）
  onContextMenu(e) {
    return this.onSkip(e);
  },

  onDestroy() {
    // 组件被换层/回标题销毁时，若对话还没读完也要释放冻结标记
    this.$state.talking = false;
    if (this.$state.talkRef === this) {
      this.$state.talkRef = null;
    }
    this.skipChain = false;
    this.$event.off("talk", this.onTalk);
    this.$event.off("gotoMap", this.clearTalk);
    this.$event.off("gotoTitle", this.clearTalk);
  },

  // 左栏 = 说话人名字（头像上方）+ 头像，两者作为一组整体垂直居中。
  // 早先按说话人上下交替（左上/左下），对话来回时头像上下跳，读着别扭；
  // 现在固定左栏、只换人不换位。坐标相对父节点（对话框），不是屏幕坐标。
  renderAvatar(item, boxHeight) {
    const src = item.avatar;
    // 名字 + 间距 + 头像 = 整组高度，整组在框内上下居中
    const groupHeight = NAME_HEIGHT + NAME_GAP + AVATAR_SIZE;
    const startY = (boxHeight - groupHeight) / 2;
    return (
      <view>
        <view
          text={item.speaker || ""}
          position={{ x: 0.15, y: startY }}
          size={{ width: AVATAR_SIZE, height: NAME_HEIGHT }}
          style={{ font: DIALOG_FONT, textAlign: "center", fillStyle: PANEL.text }}
        />
        <view
          image={src.image}
          position={{ x: 0.21, y: startY + NAME_HEIGHT + NAME_GAP + 0.06 }}
          size={{ width: AVATAR_SIZE - 0.12, height: AVATAR_SIZE - 0.12 }}
          sposition={{ sx: src.sx, sy: src.sy }}
          spixelRatio={{ swidth: src.scale, sheight: src.scale }}
        />
      </view>
    );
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
    const { boxWidth, boxHeight, textX, hasAvatar } = this.layout;
    const item = this.layout.items[Math.min(this.index, this.layout.items.length - 1)];
    const boxY = screen.height - boxHeight - 1;
    const textWidthCells = boxWidth - textX - TEXT_PAD;

    return (
      <view
        position={{ x: 1, y: boxY }}
        size={{ width: boxWidth, height: boxHeight }}
        bgColor={PANEL.panel}
        border={PANEL_BORDER}
        style={{ font: DIALOG_FONT, fillStyle: PANEL.text }}
        onClick={this.onClick}
        onContextMenu={this.onContextMenu}
      >
        {item.lines.map((line, i) => (
          <view
            key={i}
            text={line}
            position={{ x: textX, y: TEXT_PAD + i * LINE_HEIGHT }}
            size={{ width: textWidthCells, height: 1 }}
            style={{ font: DIALOG_FONT, textAlign: "left", fillStyle: PANEL.text }}
          />
        ))}
        {hasAvatar && (
          <view
            position={{ x: AVATAR_GUTTER - 0.15, y: 0.2 }}
            size={{ width: 0.03, height: boxHeight - 0.4 }}
            bgColor={PANEL.line}
          />
        )}
        {hasAvatar && item.avatar && this.renderAvatar(item, boxHeight)}
        {/* 右下角翻页提示：居中绘制，锚点与尺寸一致，不会像右对齐那样
            把文字画到可点区域之外 */}
        <view
          text={this.index < this.talks.length - 1 ? "▼" : "▼ 完成"}
          position={{ x: boxWidth - 3.1, y: boxHeight - 1.05 }}
          size={{ width: 2.8, height: 0.9 }}
          style={{ font: DIALOG_FONT, textAlign: "center", fillStyle: PANEL.gold }}
        />
        {/* 跳过：单句对白也留着（原来只在还有下一句时才出现，短对话上
            看不到这个按钮，很容易以为没有跳过）。右键框内、Esc/X 等价 */}
        <view
          text="跳过"
          position={{ x: boxWidth - 2.7, y: 0.14 }}
          size={{ width: 2.4, height: 0.95 }}
          bgColor={PANEL.header}
          border={BUTTON_BORDER}
          style={{ font: DIALOG_FONT, textAlign: "center", fillStyle: PANEL.gold }}
          onClick={this.onSkip}
        ></view>
      </view>
    );
  },
};
