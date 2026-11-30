// 状态栏各条目仅取值与图标帧不同，其余布局/事件完全一致。
const STATUS_ROWS = [
  { sy: 2, value: (save) => save.hero.lv },
  { sy: 3, value: (save) => save.hero.hp },
  { sy: 4, value: (save) => save.hero.atk },
  { sy: 5, value: (save) => save.hero.def },
  { sy: 6, value: (save) => save.hero.exp },
  { sy: 7, value: (save) => save.money },
  { sy: 8, value: (save) => save.items.yellowKey },
  { sy: 9, value: (save) => save.items.blueKey },
  { sy: 10, value: (save) => save.items.redKey },
];

export default {
  onCreate() {
    this.wrapProps = {
      position: { x: 1, y: 1 },
      style: { font: "24px 楷体" },
    };
  },

  onClick({ props }) {
    const { event, data } = props;
    if (event) {
      this.$event.emit(event, data);
    }
  },

  render() {
    const { wrapProps, $state } = this;
    const { save } = $state;
    const size = { width: 1, height: 1 };

    return (
      <view {...wrapProps}>
        {STATUS_ROWS.map(({ sy, value }, index) => (
          <view
            position={{ y: index * 1.2 + 0.2 }}
            size={{ width: 4 }}
            event="message"
            data="属性"
            onClick={this.onClick}
          >
            <view image="icons" size={size} sposition={{ sy }} />
            <view
              position={{ x: 1.5 }}
              size={{ height: 1, width: 2.5 }}
              bgColor="rgba(0,0,0,.5)"
              text={value(save)}
            ></view>
          </view>
        ))}
      </view>
    );
  },
};
