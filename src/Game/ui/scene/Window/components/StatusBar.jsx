// 状态栏各条目仅取值与图标帧不同，其余布局/事件完全一致。
// 直接 gotoMap 到某层（调试/剧情跳转）时存档可能还没初始化，
// 取值保持防御性，避免状态栏读 undefined.lv 把整帧渲染打断。
const hero = (save) => (save && save.hero) || {};
const items = (save) => (save && save.items) || {};

const STATUS_ROWS = [
  { sy: 2, value: (save) => hero(save).lv || 0, describe: (v) => `等级：${v} 级` },
  { sy: 3, value: (save) => hero(save).hp || 0, describe: (v) => `当前生命：${v} 点` },
  { sy: 4, value: (save) => hero(save).atk || 0, describe: (v) => `当前攻击力：${v} 点` },
  { sy: 5, value: (save) => hero(save).def || 0, describe: (v) => `当前防御力：${v} 点` },
  { sy: 6, value: (save) => hero(save).exp || 0, describe: (v) => `当前经验：${v} 点` },
  { sy: 7, value: (save) => (save && save.money) || 0, describe: (v) => `持有金币：${v} 枚` },
  { sy: 8, value: (save) => items(save).yellowKey || 0, describe: (v) => `持有黄钥匙：${v} 把` },
  { sy: 9, value: (save) => items(save).blueKey || 0, describe: (v) => `持有蓝钥匙：${v} 把` },
  { sy: 10, value: (save) => items(save).redKey || 0, describe: (v) => `持有红钥匙：${v} 把` },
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
        {STATUS_ROWS.map(({ sy, value, describe }, index) => (
          <view
            // 与操作栏一致：整数行距 + height:1，保证可见位置与命中格重合
            position={{ y: index }}
            size={{ width: 4, height: 1 }}
            event="message"
            data={describe(value(save))}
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
