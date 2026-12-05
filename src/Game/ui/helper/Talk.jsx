import {
  ACTIVE_BORDER,
  BUTTON_BORDER,
  DIALOG_FONT,
  PANEL,
  PANEL_BORDER,
} from "../modal/theme";

// 台词前缀「勇士：」→ 头像图源。
// npcs.png 一行一个 NPC、每行两帧横排（32px/帧），所以 sposition.sy 就是
// npcs.dat 里的行序；hero.png 是 4x4（4 朝向 x 4 帧），sy=0 为正面。
// boss.png 例外：3x3 格一帧，魔龙 sy=0、血影 sy=3，靠 scale 告诉引擎帧尺寸。
const SPEAKERS = {
  勇士: { image: "Characters/hero.png", sx: 0, sy: 0, scale: 1 },
  仙子: { image: "npcs", sx: 0, sy: 3, scale: 1 },
  老人: { image: "npcs", sx: 0, sy: 0, scale: 1 },
  商人: { image: "npcs", sx: 0, sy: 1, scale: 1 },
  小偷: { image: "npcs", sx: 0, sy: 2, scale: 1 },
  公主: { image: "npcs", sx: 0, sy: 6, scale: 1 },
  魔法师: { image: "npcs", sx: 0, sy: 7, scale: 1 },
  魔龙: { image: "boss", sx: 0, sy: 0, scale: 3 },
  血影: { image: "boss", sx: 0, sy: 3, scale: 3 },
};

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

// 从「仙子：……」里取说话人。只认白名单：台词里还有「记住：」「（原版设定：」
// 这类冒号，按正则盲取会造出不存在的说话人。认不出来就沿用上一句的说话人。
function parseSpeaker(text, prev) {
  const first = String(text).split("\n")[0];
  const matched = /^([^：:\s]{1,6})[：:]/.exec(first);
  if (matched && SPEAKERS[matched[1]]) {
    return matched[1];
  }
  return prev;
}

// 整段对话一次性排好版：折行结果、每句的说话人与头像位置、对话框高度。
// 对话框高度取整段的最大行数，避免逐句高度不一导致框体上下跳。
function buildLayout(list, screen) {
  const boxWidth = screen.width - 2;
  const pixelRatio = screen.pixelRatio || 32;
  let prevSpeaker = null;
  let side = "up";
  const items = list.map((raw) => {
    const text = String(raw == null ? "" : raw);
    const speaker = parseSpeaker(text, prevSpeaker);
    // 换人即换边：同一个人连说几句保持原位，只有说话人变了才上下交替。
    if (prevSpeaker !== null && speaker !== prevSpeaker) {
      side = side === "up" ? "down" : "up";
    }
    prevSpeaker = speaker;
    return { text, speaker, avatar: SPEAKERS[speaker] || null, side };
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
    this.$state.talking = false;
    next && next();
  },

  onTalk(data, mixin, next) {
    const list = Array.isArray(data) ? data : [data];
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

  // 头像两个位置都在对话框内部：side=up 贴框内左上，side=down 贴框内左下。
  // 早期把「上」画在框外上方，会压住左侧状态栏的攻击/防御数值，观感别扭；
  // 统一收进框内后，头像只在左栏内上下移动，人物与台词列互不干扰。
  // 坐标是相对父节点（对话框）的，不是屏幕坐标。
  renderAvatar(item, boxHeight) {
    const src = item.avatar;
    const y = item.side === "up" ? 0.12 : boxHeight - AVATAR_SIZE - 0.12;
    return (
      <view
        position={{ x: 0.15, y }}
        size={{ width: AVATAR_SIZE, height: AVATAR_SIZE }}
        bgColor={PANEL.panel}
        border={ACTIVE_BORDER}
      >
        <view
          image={src.image}
          position={{ x: 0.06, y: 0.06 }}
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
      this.layout = buildLayout(this.talks, screen);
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
        {this.index < this.talks.length - 1 && (
          <view
            text="跳过"
            position={{ x: boxWidth - 2.7, y: 0.14 }}
            size={{ width: 2.4, height: 0.95 }}
            bgColor={PANEL.header}
            border={BUTTON_BORDER}
            style={{ font: DIALOG_FONT, textAlign: "center", fillStyle: PANEL.gold }}
            onClick={this.onSkip}
          />
        )}
      </view>
    );
  },
};
