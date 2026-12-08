import { PANEL, PANEL_BORDER, SECTION_FONT, SCENE_FONT } from "../../modal/theme";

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
      align: "center",
      verticalAlign: "middle",
      style: {
        font: SCENE_FONT,
        fillStyle: PANEL.gold,
      },
      // 命中判定按 size 的宽高计算；原来注释掉导致宽高为 0，
      // 「点击继续」永远无法命中，通关/序章卡死。给足按钮尺寸。
      size: {
        width: 8,
        height: 2,
      },
      position: {
        x: screenWidth / 2,
        y: screenHeight / 2,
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
        onClick={this.onClick}
        text={this.isEnding ? "确 认" : "点击继续"}
      ></view>
    );
  },

  // 滚动中的点击 = 直接跳到结尾（长文本不必干等），落点在「点击继续」上。
  // 结局禁用：必须自然滚到底，不能跳过剧情。
  skipScroll() {
    if (this.ready || this.isEnding) {
      return;
    }
    this.scrollText.position.y = -this.max;
    this.ready = true;
  },

  renderScrollText() {
    const { lineHeight } = this;
    // 文字节点自身没有 size，点不中；外面套一层满屏透明 view 承载「点击跳过」。
    // 结局不绑点击，满屏点按不做任何事。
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
        </view>
      </view>
    );
  },

  render() {
    const scrollTextStyle = this.scrollText.position;

    if (scrollTextStyle.y + this.max > 0) {
      scrollTextStyle.y -= this.scrollSpeed;
    } else {
      this.ready = true;
    }

    return this.ready ? this.renderContinue() : this.renderScrollText();
  },
};
