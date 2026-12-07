import { PANEL, BUTTON_BORDER, ACTIVE_BORDER, BUTTON_FONT, MINI_FONT } from "../../ui/modal/theme";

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
      // 选项之间的额外空隙（格）。标题页「开始」「继续」要留 0.3 格，
      // 商店选项原本是 0.85 高的框配 1 格行距（等价 gap 0.15）。
      gap: optionSize.gap ?? 0,
    };
    // 只有弹窗里的 Select（商店）把自己挂给键盘导航；标题页走自己的 titleRef。
    this.registerRef = !!this.props.registerRef;
    if (this.registerRef) {
      this.$state.modalSelectRef = this;
    }
  },

  onDestroy() {
    if (this.registerRef && this.$state.modalSelectRef === this) {
      this.$state.modalSelectRef = null;
    }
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

  // 键盘导航：在可选项里循环移动，自动跳过买不起（disabled）的行。
  // delta = 1 向下，-1 向上；全 disabled 时保持原位。
  moveSelection(delta) {
    const options = this.props.options || [];
    const total = options.length;
    if (!total) {
      return this.activeIndex;
    }
    const enabled = [];
    options.forEach((option, index) => {
      if (!option.disabled) {
        enabled.push(index);
      }
    });
    if (!enabled.length) {
      return this.activeIndex;
    }
    let pos = enabled.indexOf(this.activeIndex);
    if (pos < 0) {
      pos = 0; // 当前项被置灰时落到第一个可选项
    }
    this.activeIndex = enabled[(pos + delta + enabled.length) % enabled.length];
    this.onChange();
    return this.activeIndex;
  },

  // 键盘确认（Enter / 空格），与点击当前行等价。
  confirm() {
    this.onConfirm();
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
    const { width, height, font, border, activeBorder, gap } = this.optionSize;
    // 文字水平居中靠 context.textAlign=center（见 Draw.drawTextAt），
    // 需要 view 自身带 size.width 才会按框宽偏移到中心；垂直居中用 middle。
    const baseStyle = { textAlign: "center", textBaseline: "middle", font: font || BUTTON_FONT };
    // 行距 = 框高 + 额外空隙。gap 为 0 时等价于旧的「每项占 1 格」。
    const rowHeight = height + gap;
    const selects = this.props.options.map(({ text, price, disabled }, index) => {
      const active = index === this.activeIndex;
      const y = index * rowHeight;
      // 带价签的行（商店）：文字左对齐、价格右对齐，买不起时整行置灰。
      if (price) {
        return (
          <view
            position={{ x: 0, y }}
            size={{ height, width }}
            border={active && !disabled ? activeBorder : border}
            bgColor={disabled ? PANEL.emptyBg : active ? PANEL.goldBg : PANEL.offBg}
            index={index}
            onClick={this.onClick}
          >
            <view
              text={text}
              position={{ x: 0.3, y: 0 }}
              size={{ width: width - 2.7, height }}
              style={{
                font: font || BUTTON_FONT,
                textAlign: "left",
                textBaseline: "middle",
                fillStyle: disabled ? PANEL.muted : active ? PANEL.gold : PANEL.text,
              }}
            />
            <view
              text={price.text}
              // textAlign:right 以 position.x 为右边缘
              position={{ x: width - 0.2, y: 0 }}
              size={{ width: 2.3, height }}
              style={{
                font: MINI_FONT,
                textAlign: "right",
                textBaseline: "middle",
                fillStyle: disabled ? PANEL.muted : price.kind === "gain" ? PANEL.on : PANEL.gold,
              }}
            />
          </view>
        );
      }
      // 命中判定是像素级的（EventStream.calcEvent 按画布坐标比对矩形），
      // 所以小数行距既能精确点到，也不会出现「看得见点不到」。
      const select = (
        <view
          text={text}
          position={{ x: 0, y }}
          size={{ height, width }}
          border={active ? activeBorder : border}
          bgColor={active ? PANEL.goldBg : PANEL.offBg}
          style={{ ...baseStyle, fillStyle: active ? PANEL.gold : PANEL.text }}
          index={index}
          onClick={this.onClick}
        ></view>
      );
      return select;
    });
    return <view {...this.props}>{selects}</view>;
  },
};
