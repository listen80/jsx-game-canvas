import { PANEL, BUTTON_BORDER, ACTIVE_BORDER, BUTTON_FONT } from "../../ui/modal/theme";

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
      // 引擎 drawBorder 只认 { width, color }；边框与选中态统一走主题，
      // 不再出现黑底上的白色描边。
      border: optionSize.border || BUTTON_BORDER,
      activeBorder: optionSize.activeBorder || ACTIVE_BORDER,
    };
  },
  // 选中项可以被外部受控：props.activeIndex 变化时同步内部状态。
  // 标题页据此在「有存档 → 高亮继续 / 无存档 → 高亮开始」之间切换。
  onUpdate(props, prevProps) {
    if (
      props.activeIndex !== undefined &&
      props.activeIndex !== prevProps?.activeIndex
    ) {
      this.activeIndex = props.activeIndex;
    }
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

  onClick(e) {
    // 商店选项嵌在 Modal 里：不阻断冒泡会继续命中遮罩的 onClose，
    // 导致刚兑换完商店就被关掉（真实点击才暴露，直接调 handler 不会）。
    e.cancelBubble = true;
    this.activeIndex = e.props.index;
    this.onConfirm();
  },

  onMouseMove({ props }) {
    this.activeIndex = props.index;
    this.onChange();
  },

  render() {
    const { width, height, font, border, activeBorder } = this.optionSize;
    // 文字水平居中靠 context.textAlign=center（见 Draw.drawTextAt），
    // 需要 view 自身带 size.width 才会按框宽偏移到中心；垂直居中用 middle。
    const baseStyle = { textAlign: "center", textBaseline: "middle", font: font || BUTTON_FONT };
    const selects = this.props.options.map(({ text }, y) => {
      const active = y === this.activeIndex;
      // 命中判定按 Math.floor(gameY) 取整数格；用整数间距让可点区域
      // 与可见边框完全重合（原来 1.2 的间距让上半格点不到「继续」）
      const select = (
        <view
          text={text}
          position={{ x: 0, y }}
          size={{ height, width }}
          border={active ? activeBorder : border}
          bgColor={active ? PANEL.goldBg : PANEL.offBg}
          style={{ ...baseStyle, fillStyle: active ? PANEL.gold : PANEL.text }}
          index={y}
          onClick={this.onClick}
        ></view>
      );
      return select;
    });
    return <view {...this.props}>{selects}</view>;
  },
};
