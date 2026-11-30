export default {
  onCreate() {
    const { width, height } = this.$config.screen;
    console.log(this.props);
    const props = this.props;
    this.wrapProps = {
      size: { width, height },
      bgColor: "rgba(0,0,0,0.4)",
      onClick(e) {
        // 遮罩吞掉点击，不透传到下层地图/操作栏；点遮罩关闭弹窗
        e.cancelBubble = true;
        (props.onClose || props.onClick)?.();
      },
    };
    this.closeButtonProps = {
      text: "X",
      size: {
        height: 1,
        width: 1,
      },
      position: {
        x: 1,
        y: 1,
      },
    };
  },
  render() {
    if (this.props.show) {
      return (
        <view {...this.wrapProps}>
          <view {...this.closeButtonProps}></view>
          {this.children}
        </view>
      );
    }
  },
};
