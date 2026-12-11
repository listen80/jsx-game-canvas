import { PANEL, HUD_FONT, HUD_FONT_SM } from "@/ui/modal/theme";
import { centeredColumnLayout } from "@/utils/layout";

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
  // 经验原来用 icons 第 6 行（绿色上箭头），和楼梯/出口图标撞脸，
  // 直接写成「EXP」两个字母，一眼区分于等级/生命/攻防。
  { label: "EXP", value: (save) => hero(save).exp || 0, describe: (v) => `当前经验：${v} 点` },
  // 金币与钥匙直接复用地图事件同款 items 精灵（钱袋/三色钥匙），
  // 不再维护 icons 图集里的重复副本。
  {
    value: (save) => (save && save.money) || 0,
    describe: (v) => `持有金币：${v} 枚`,
    item: "moneyPocket",
  },
  {
    value: (save) => items(save).yellowKey || 0,
    describe: (v) => `持有黄钥匙：${v} 把`,
    item: "yellowKey",
  },
  {
    value: (save) => items(save).blueKey || 0,
    describe: (v) => `持有蓝钥匙：${v} 把`,
    item: "blueKey",
  },
  {
    value: (save) => items(save).redKey || 0,
    describe: (v) => `持有红钥匙：${v} 把`,
    item: "redKey",
  },
];

export default {
  onCreate() {
    this.wrapProps = {
      position: { x: 1, y: 1 },
      style: { font: HUD_FONT },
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
    // 金币/钥匙行按 items 图集的行序（sy）取帧，与地图事件完全同源
    const itemsTable = (this.$loader.getResource("sprites") || {}).items || {};
    // 图集行序即表内键下标（记录里不再存冗余 sy）
    const itemOrder = Object.keys(itemsTable);

    // 条目之间留 0.2 格间隙；整列在可用高度内垂直居中，
    // 让顶部与底部各留同样宽的缝隙，不再把最后一项贴死在底墙上。
    // 引擎命中已改为像素级判定，小数行距不会造成点击错位。
    const { gap, firstY } = centeredColumnLayout(
      STATUS_ROWS.length,
      this.$config.screen.height
    );

    return (
      <view {...wrapProps}>
        {STATUS_ROWS.map(({ sy, item, label, value, describe }, index) => {
          const v = value(save);
          const itemSy = item ? (itemsTable[item] ? Math.max(0, itemOrder.indexOf(item)) : 0) : null;
          return (
            <view
              position={{ y: firstY + index * (1 + gap) }}
              size={{ width: 4, height: 1 }}
              event="message"
              data={describe(v)}
              onClick={this.onClick}
            >
              {label ? (
                <view
                  text={label}
                  position={{ x: 0, y: 0 }}
                  size={size}
                  style={{ font: HUD_FONT_SM, textAlign: "center", textBaseline: "middle", fillStyle: PANEL.text }}
                />
              ) : itemSy != null ? (
                <view position={{ x: -0.2 }} image="items" size={size} sposition={{ sy: itemSy }} />
              ) : (
                <view position={{ x: -0.2 }} image="icons" size={size} sposition={{ sy }} />
              )}
              <view
                position={{ x: 1.5 }}
                size={{ height: 1, width: 2.5 }}
                bgColor={PANEL.hudBg}
                text={v}
                style={{ fillStyle: PANEL.gold }}
              ></view>
            </view>
          );
        })}
      </view>
    );
  },
};
