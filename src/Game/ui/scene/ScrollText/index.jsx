
export default {
  onCreate() {
    const { text, bgm } = this.$state.map;

    this.mapBgm = this.$sound.play("bgm", bgm);

    this.textArr = text.split("\n");

    const screenWidth = this.$config.screen.width;
    const screenHeight = this.$config.screen.height;

    this.scrollSpeed = 1 / 16;
    this.scrollSpeed = 1;
    this.lineHeight = 1.5;

    const continueMessageFontSize = 64;

    this.scrollText = {
      position: {
        x: 1,
        y: 13,
      },
      style: {
        font: "24px 楷体",
        textAlign: "left",
        textBaseline: "top",
      },
    };

    this.continueMessage = {
      align: "center",
      verticalAlign: "middle",
      style: {
        font: `${continueMessageFontSize}px 楷体`,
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
      bgColor: "red",
      // border: { width: 3 }
    };

    this.max = this.textArr.length * this.lineHeight;
    // this.onClick()
  },

  onDestroy() {
    this.mapBgm.pause();
  },

  onClick() {
    this.$event.emit('startGame')
    // if (this.$state.map.events) {
    //   this.$state.map.events.forEach((event) => {
    //     const { type, data } = event;
    //     this.$event.emit(type, data);
    //   });
    // }
  },

  renderContinue() {
    return (
      <view
        {...this.continueMessage}
        onClick={this.onClick}
        text="点击继续"
      ></view>
    );
  },

  renderScrollText() {
    const { lineHeight } = this;
    return (
      <view {...this.scrollText}>
        {this.textArr.map((text, index) => (
          <view position={{ y: index * lineHeight }} text={text}></view>
        ))}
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
