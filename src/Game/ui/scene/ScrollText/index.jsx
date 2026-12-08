import { PANEL, PANEL_BORDER, SECTION_FONT, BUTTON_FONT } from "../../modal/theme";

export default {
  onCreate() {
    const { text } = this.$state.map;

    this.textArr = text.split("\n");

    // 结局场景（事件链是 gotoTitle）：不允许点击跳过，必须等文本自然滚到
    // 最底部才出确认按钮；序章仍保留点击直达结尾。
    const events = Array.isArray(this.$state.map && this.$state.map.events)
      ? this.$state.map.events
      : [];
    this.isEnding = events.some((e) => e.type === "gotoTitle");

    const screenWidth = this.$config.screen.width;
    const screenHeight = this.$config.screen.height;

    // render() 每帧调用一次，这个值就是「每帧滚动多少格」。原来写 1，等于
    // 60 格/秒——序章 17 行、结局 6 行的长文本 0.4 秒就整段划过去了，
    // 玩家根本来不及读。改成每秒约 0.3 格（一行 1.5 格停留 5 秒），
    // 并允许点击直接跳到结尾。
    this.screenWidth = screenWidth;
    this.screenHeight = screenHeight;
    this.scrollSpeed = 0.005;
    this.lineHeight = 1.5;

    // 继续/确认按钮：作为滚动内容排在最后一行文本下方，随文本一起上滚，
    // 不替换、不隐藏滚动组件。按钮高 20px（设计坐标 1 格 = 32px）。
    this.btnH = 20 / 32;
    this.btnW = 4;
    this.btnGap = 0.5;

    this.scrollText = {
      position: {
        x: 1,
        y: 13,
      },
      style: {
        font: SECTION_FONT,
        textAlign: "left",
        textBaseline: "top",
        fillStyle: PANEL.text,
      },
    };

    this.continueMessage = {
      style: {
        font: BUTTON_FONT,
        textAlign: "center",
        fillStyle: PANEL.gold,
      },
      size: {
        width: this.btnW,
        height: this.btnH,
      },
      bgColor: PANEL.panel,
      border: PANEL_BORDER,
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
    const { type, data } = e;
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
    return (
      <view
        {...this.continueMessage}
        position={{ x: (this.screenWidth - this.btnW) / 2, y: this.max + this.btnGap }}
        verticalAlign="middle"
        onClick={this.onClick}
        text={this.isEnding ? "确 认" : "点击继续"}
      />
    );
  },

  // 滚动中的点击 = 直接跳到结尾（长文本不必干等），落点在「点击继续」上。
  // 结局禁用：必须自然滚到底，不能跳过剧情。
  skipScroll() {
    if (this.ready || this.isEnding) {
      return;
    }
    this.scrollText.position.y = this.targetY();
    this.ready = true;
  },

  // 内容总高：文本 + 按钮间距 + 按钮高。
  contentHeight() {
    return this.max + this.btnGap + this.btnH;
  },

  // 滚到底的停点：内容底部距屏幕底边留 1 格，最后一行文本与按钮都落在
  // 下半屏可见区，而不是被顶出屏幕。
  targetY() {
    return this.screenHeight - 1 - this.contentHeight();
  },

  renderScrollText() {
    const { lineHeight } = this;
    // 文字节点自身没有 size，点不中；外面套一层满屏透明 view 承载「点击跳过」。
    // 结局不绑点击，满屏点按不做任何事。按钮排在文本末尾，随滚动一起移动。
    return (
      <view
        position={{ x: 0, y: 0 }}
        size={{ width: this.screenWidth, height: this.screenHeight }}
        onClick={this.isEnding ? undefined : this.skipScroll}
      >
        <view {...this.scrollText}>
          {this.textArr.map((text, index) => (
            <view position={{ y: index * lineHeight }} text={text}></view>
          ))}
          {this.renderContinue()}
        </view>
      </view>
    );
  },

  render() {
    const scrollTextStyle = this.scrollText.position;
    const target = this.targetY();

    if (scrollTextStyle.y > target) {
      scrollTextStyle.y -= this.scrollSpeed;
    } else {
      scrollTextStyle.y = target;
      this.ready = true;
    }

    return this.renderScrollText();
  },
};
