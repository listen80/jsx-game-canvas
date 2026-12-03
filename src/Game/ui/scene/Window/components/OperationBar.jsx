import { PANEL, HUD_FONT, HUD_FONT_SM } from "../../../modal/theme";
import { getFloorName } from "../../../../utils/floorName";

export default {
  onCreate() {
    this.wrapProps = {
      position: { x: 18, y: 1 },
      style: { font: HUD_FONT },
      // 保留空 handler：该 view 需占据命中区域，删掉会改变点击分发
      onClick() {},
    };
  },

  onClick({ props }) {
    const { event, data } = props;
    if (event) {
      this.$event.emit(event, data);
    }
  },

  render() {
    const { mapId } = this.$state;
    const map = this.$loader.getResource("maps")[mapId];
    // 楼层名统一走 floorName（23 层三条支线用「炎 / 心」而不是「东 / 西」）
    const floorName = getFloorName(mapId, map);
    const rowProperty = [
      {
        // 游戏标题：点击打开「关于魔塔」弹窗（简介 + 冒险概况 + 返回标题）
        text: this.$config.title,
        sposition: { sy: 0 },
        event: "toggleShowAbout",
      },
      {
        // 当前楼层名：点击打开「本层情报」弹窗。MT23e/s/w 都叫「第23层·X」，
        // 比普通层名长，用 fontSize 字段给文字区单独设小字号，避免溢出右栏。
        text: floorName,
        fontSize: floorName.length > 4 ? HUD_FONT_SM : HUD_FONT,
        sposition: { sy: 1 },
        event: "toggleShowFloorInfo",
      },
      {
        // 怪物图鉴入口：文案改为「洞察」，更贴合"查看情报"的意思
        text: "洞察",
        sposition: { sy: 11 },
        event: "toggleShowEnemyInfo",
      },
      {
        text: "罗盘",
        sposition: { sy: 12 },
        event: "toggleShowCompass",
      },
      {
        text: "商店",
        sposition: { sy: 13 },
        event: "toggleShowShopList",
      },
      {
        text: "物品",
        sposition: { sy: 17 },
        event: "toggleShowInventory",
      },
      {
        text: "读档",
        sposition: { sy: 15 },
        event: "toggleLoadSlots",
      },
      {
        text: "存档",
        sposition: { sy: 14 },
        event: "toggleSaveSlots",
      },
      {
        text: "设置",
        sposition: { sy: 16 },
        event: "toggleShowConfig",
      },
    ];
    const size = { width: 1, height: 1 };

    // 与状态栏一致：条目间留 0.2 格间隙，整列在可用高度内垂直居中，
    // 顶部与底部各留同样宽的缝隙，不再把最后一项贴死在底墙上。
    // 命中判定现在是像素级的，小数行距同样能精确点到。
    const gap = 0.2;
    const usableHeight = this.$config.screen.height - 2; // 从 y=1 到底部墙 y=height-1
    const rowsHeight = rowProperty.length + (rowProperty.length - 1) * gap;
    const firstY = (usableHeight - rowsHeight) / 2;

    return (
      <view {...this.wrapProps}>
        {rowProperty.map(({ sposition, text, event, data, fontSize }, index) => {
          return (
            <view
              position={{ y: firstY + index * (1 + gap) }}
              size={{ width: 4, height: 1 }}
              event={event}
              data={data}
              onClick={this.onClick}
            >
              <icon image="icons" size={size} sposition={sposition} />
              <text
                position={{ x: 1.5 }}
                size={{ height: 1, width: 2.5 }}
                style={{
                  font: fontSize || HUD_FONT,
                  fillStyle: PANEL.text,
                  textAlign: "center",
                }}
                // text={text}
                bgColor={PANEL.hudBg}
              >
                {text}
              </text>
            </view>
          );
        })}
      </view>
    );
  },
};
