export default {
  onCreate() {
    const { activeIndex = 0 } = this.props;
    this.activeIndex = activeIndex;
    // 选项框尺寸可由调用方通过 optionSize 覆盖（商店选项文字较长需要更宽的框）。
    // 未指定时沿用旧行为：宽取 style.width（标题页=3），高=1。
    const optionSize = this.props.optionSize || {};
    this.optionSize = {
      width: optionSize.width || this.props?.style?.width || 3,
      height: optionSize.height || 1,
      font: optionSize.font || null,
      // 引擎 drawBorder 只认 { width, color }。原来写 {width:3, height:5}
      // 的 height 无效、且缺 color（黑底上描边不可见），统一用白色细边框。
      border: optionSize.border || { width: 1, color: "white" },
    };
  },
  onChange() {
    this.props.onChange?.(
      this.props.options[this.activeIndex],
      this.activeIndex
    );
  },

  onConfirm() {
    const option = this.props.options[this.activeIndex];
    if (option) {
      this.props.onConfirm?.(option, this.activeIndex);
    }
  },

  onClick({ props }) {
    this.activeIndex = props.index;
    this.onConfirm();
  },

  onMouseMove({ props }) {
    this.activeIndex = props.index;
    this.onChange();
  },

  render() {
    const { width, height, font, border } = this.optionSize;
    // 文字水平居中靠 context.textAlign=center（见 Draw.drawTextAt），
    // 需要 view 自身带 size.width 才会按框宽偏移到中心；垂直居中用 middle。
    const textStyle = { textAlign: "center", textBaseline: "middle" };
    if (font) {
      textStyle.font = font;
    }
    const selects = this.props.options.map(({ text }, y) => {
      // 命中判定按 Math.floor(gameY) 取整数格；用整数间距让可点区域
      // 与可见边框完全重合（原来 1.2 的间距让上半格点不到「继续」）
      const select = (
        <view
          text={text}
          position={{ x: 0, y }}
          size={{ height, width }}
          border={border}
          style={textStyle}
          index={y}
          onClick={this.onClick}
        ></view>
      );
      return select;
    });
    return <view {...this.props}>{selects}</view>;
  },
};
