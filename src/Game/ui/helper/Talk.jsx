import { PANEL, PANEL_BORDER, DIALOG_FONT } from "../modal/theme";

// 人物对话：收到 talk 事件后逐句显示，点击翻页，读完后继续事件链。
// 注意事件总线回调签名是 (data, mixin, next)，不是 ($state, data, next)。
export default {
  onCreate() {
    this.talks = null;
    this.index = 0;
    this.next = null;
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
    this.$state.talking = false;
    next && next();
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

  // 读完剩余对话并续接事件链。onClick 翻到最后一句与「跳过」按钮共用此收尾逻辑。
  finishTalk() {
    const next = this.next;
    this.talks = null;
    this.index = 0;
    this.next = null;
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

  render() {
    if (!this.talks || !this.talks.length) {
      return null;
    }
    const { width, height } = this.$config.screen;
    const boxWidth = width - 2;
    const boxHeight = 4;
    const text = this.talks[this.index] || "";
    // Canvas 不自动折行，按显式 \n 拆行
    const lines = String(text).split("\n");
    return (
      <view
        position={{ x: 1, y: height - boxHeight - 1 }}
        size={{ width: boxWidth, height: boxHeight }}
        bgColor={PANEL.panel}
        border={PANEL_BORDER}
        style={{ font: DIALOG_FONT, fillStyle: PANEL.text }}
        onClick={this.onClick}
      >
        {lines.map((line, i) => (
          <view
            key={i}
            text={line}
            position={{ x: 0.4, y: 0.4 + i * 1.1 }}
            size={{ width: boxWidth - 0.8, height: 1 }}
            style={{ font: DIALOG_FONT, textAlign: "left", fillStyle: PANEL.text }}
          />
        ))}
        <view
          text={this.index < this.talks.length - 1 ? "▼" : "▼ 完成"}
          position={{ x: boxWidth - 2, y: boxHeight - 1 }}
          size={{ width: 1.6, height: 1 }}
          style={{ font: DIALOG_FONT, textAlign: "right", fillStyle: PANEL.gold }}
        />
        {this.index < this.talks.length - 1 && (
          <view
            text="跳过"
            position={{ x: boxWidth - 2.2, y: 0.15 }}
            size={{ width: 1.8, height: 0.8 }}
            style={{ font: DIALOG_FONT, textAlign: "right", fillStyle: PANEL.gold }}
            onClick={this.onSkip}
          />
        )}
      </view>
    );
  },
};
