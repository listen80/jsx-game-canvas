import { toggleShowInventory, toggleShowItemCodex } from "@/events/mota";
import { isOutsidePanel } from "@/utils/modals";
import {
  PANEL,
  PANEL_BORDER,
  BUTTON_BORDER,
  TITLE_FONT,
  SECTION_FONT,
  BUTTON_FONT,
  LIST_FONT,
  SMALL_FONT,
} from "@/ui/modal/theme";

const WIDTH = 14;
const COLS = 2;
const CARD_W = 6.15;
const COL_GAP = 0.2;
const ROW_H = 0.72;
const ICON = 0.62;
const SECTION_H = 0.55;
const SECTION_GAP = 0.22;
// 分组带列头时，列头占的高度（「剑」「盾」两字）
const COL_LABEL_H = 0.4;

// 只展示真正留在身上的东西：装备（剑 + 盾牌）、特殊道具。
// 钥匙/宝石/药水/飞羽/钱袋等拾取即生效的消耗品不占物品栏。
// 装备按「一列剑、一列盾」固定成两列，不按持有顺序混排。
const EQUIP_COLUMNS = [
  { title: "剑", ids: ["sword1", "sword3", "sword5"] },
  { title: "盾", ids: ["shield1", "shield3", "shield5"] },
];

const CATEGORIES = [
  { title: "装备", columns: EQUIP_COLUMNS },
  {
    title: "特殊道具",
    // items.dat 里 type=special 的才是随身道具，含 wand0~wand2 三把灵杖。
    // 从元数据取，新增特殊道具改 dat 就会自动出现。
    pick: (meta) =>
      Object.values(meta)
        .filter((item) => item.type === "special")
        .sort((a, b) => (a.sy || 0) - (b.sy || 0)),
  },
];

export default {
  onClose(e) {
    e.cancelBubble = true;
    this.$event.emit(toggleShowInventory);
  },

  // 跳转全量物品图鉴：互斥面板由 toggleModal 统一关掉随身物品弹窗。
  onOpenCodex(e) {
    e.cancelBubble = true;
    this.$event.emit(toggleShowItemCodex);
  },

  // 面板内部点击不冒泡到遮罩
  onPanelClick(e) {
    if (e) {
      e.cancelBubble = true;
    }
    // 命中框可能落在面板外（见 isOutsidePanel 注释），按真实矩形兜底关闭
    if (isOutsidePanel(e, this.$config.screen, this.panelSize)) {
      this.$event.emit(toggleShowInventory);
    }
  },

  // 每组按列排布，返回占的行数与起始 y（渲染每帧重算，获得道具后自动长高）
  layoutGroups(meta) {
    let y = 1.52;
    const groups = [];
    CATEGORIES.forEach((category) => {
      // 有 columns 的组：每列固定内容（剑 / 盾），列头单独占一行
      if (category.columns) {
        const columns = category.columns
          .map((column) => ({
            title: column.title,
            items: column.ids.map((id) => meta[id]).filter(Boolean),
          }))
          .filter((column) => column.items.length);
        if (!columns.length) {
          return;
        }
        const rows = Math.max(...columns.map((column) => column.items.length));
        const items = columns.reduce((all, column) => all.concat(column.items), []);
        groups.push({ title: category.title, items, y, rows, columns });
        y += SECTION_H + 0.08 + COL_LABEL_H + rows * ROW_H + SECTION_GAP;
        return;
      }
      const items = category.pick
        ? category.pick(meta)
        : category.ids.map((id) => meta[id]).filter(Boolean);
      if (!items.length) {
        return;
      }
      const rows = Math.ceil(items.length / COLS);
      groups.push({ title: category.title, items, y, rows });
      y += SECTION_H + 0.08 + rows * ROW_H + SECTION_GAP;
    });
    return { groups, endY: groups.length ? y - SECTION_GAP : y };
  },

  ownedCount(group, owned) {
    return group.items.filter((item) => (owned[item.id] || 0) > 0).length;
  },

  renderItem(x, y, item, count) {
    const has = count > 0;
    return (
      <view
        position={{ x, y }}
        size={{ width: CARD_W, height: ROW_H }}
        bgColor={has ? PANEL.stripe : PANEL.emptyBg}
        border={has ? BUTTON_BORDER : undefined}
      >
        <view
          image="items"
          sposition={{ sy: item.sy || 0 }}
          // 图集每格 32×32，显示尺寸只有 0.62 格；不指定源尺寸会只截左上角约 1/4。
          spixelRatio={{ swidth: 1, sheight: 1 }}
          position={{ x: 0.18, y: (ROW_H - ICON) / 2 }}
          size={{ width: ICON, height: ICON }}
          style={{ globalAlpha: has ? 1 : 0.35 }}
        />
        <view
          text={item.name}
          position={{ x: 1.0, y: 0 }}
          size={{ width: CARD_W - 2.5, height: ROW_H }}
          style={{ font: LIST_FONT, textAlign: "left", fillStyle: has ? PANEL.text : PANEL.muted }}
        />
        <view
          text={has ? `×${count}` : "—"}
          // textAlign:right 以 position.x 为文字右边缘
          position={{ x: CARD_W - 0.18, y: 0 }}
          size={{ width: 1.1, height: ROW_H }}
          style={{ font: BUTTON_FONT, textAlign: "right", fillStyle: has ? PANEL.gold : PANEL.muted }}
        />
      </view>
    );
  },

  renderGroup(group, owned) {
    const got = this.ownedCount(group, owned);
    const children = [
      <view
        position={{ x: 0.5, y: group.y }}
        size={{ width: WIDTH - 1, height: SECTION_H }}
        bgColor={PANEL.header}
      >
        <view
          position={{ x: 0, y: 0 }}
          size={{ width: 0.09, height: SECTION_H }}
          bgColor={PANEL.gold}
        />
        <view
          text={group.title}
          position={{ x: 0.28, y: 0 }}
          size={{ width: 6, height: SECTION_H }}
          style={{ font: SECTION_FONT, textAlign: "left", fillStyle: PANEL.gold }}
        />
        <view
          text={`${got} / ${group.items.length}`}
          position={{ x: WIDTH - 1.5, y: 0 }}
          size={{ width: 1, height: SECTION_H }}
          style={{ font: SMALL_FONT, textAlign: "right", fillStyle: PANEL.muted }}
        />
      </view>,
    ];
    if (group.columns) {
      // 列内竖排：左列全是剑，右列全是盾
      const startY = group.y + SECTION_H + 0.08;
      group.columns.forEach((column, colIndex) => {
        const x = 0.5 + colIndex * (CARD_W + COL_GAP);
        children.push(
          <view
            text={column.title}
            position={{ x: x + 0.18, y: startY }}
            size={{ width: 3, height: COL_LABEL_H }}
            style={{ font: SMALL_FONT, textAlign: "left", fillStyle: PANEL.muted }}
          />,
        );
        column.items.forEach((item, row) => {
          children.push(
            this.renderItem(x, startY + COL_LABEL_H + row * ROW_H, item, owned[item.id] || 0),
          );
        });
      });
      return children;
    }
    group.items.forEach((item, index) => {
      const col = index % COLS;
      const row = Math.floor(index / COLS);
      children.push(
        this.renderItem(
          0.5 + col * (CARD_W + COL_GAP),
          group.y + SECTION_H + 0.08 + row * ROW_H,
          item,
          owned[item.id] || 0,
        ),
      );
    });
    return children;
  },

  render() {
    const save = this.$state.save;
    const owned = save.items || {};
    const meta = this.$loader.getResource("sprites").items || {};
    const { groups, endY } = this.layoutGroups(meta);
    // 底部只留「收藏统计」一行，不再有分隔线和关闭提示。
    const height = Math.max(8, Math.min(12.6, endY + 1.15));
    // 供 onPanelClick 复算面板矩形（见 isOutsidePanel）
    this.panelSize = { width: WIDTH, height };
    const allItems = groups.reduce((all, group) => all.concat(group.items), []);
    const collected = allItems.filter((item) => (owned[item.id] || 0) > 0).length;
    // 底栏只留总进度条：各分组的 x/y 已经写在分组标题右侧，不再重复一遍
    const BAR_W = 4.6;
    const progress = allItems.length ? collected / allItems.length : 0;

    return (
      <view
        position={{
          x: this.$config.screen.width / 2,
          y: this.$config.screen.height / 2,
        }}
        size={{ width: WIDTH, height }}
        align="center"
        verticalAlign="middle"
        bgColor={PANEL.panel}
        border={PANEL_BORDER}
        onClick={this.onPanelClick}
      >
        <view position={{ x: 0, y: 0 }} size={{ width: WIDTH, height: 1 }} bgColor={PANEL.header}>
          <view
            text="随身物品"
            position={{ x: 0, y: 0 }}
            size={{ width: WIDTH, height: 1 }}
            style={{ font: TITLE_FONT, fillStyle: PANEL.gold }}
          />
          <view
            text={`金币 ${save.money || 0}`}
            position={{ x: WIDTH - 0.4, y: 0 }}
            size={{ width: 5, height: 1 }}
            style={{ font: SECTION_FONT, textAlign: "right", fillStyle: PANEL.gold }}
          />
        </view>
        <view position={{ x: 0, y: 1 }} size={{ width: WIDTH, height: 0.04 }} bgColor={PANEL.divider} />
        <view
          text="仅显示装备与特殊道具 · 消耗品即时生效，不入物品栏"
          position={{ x: 0.5, y: 1.08 }}
          size={{ width: WIDTH - 1, height: 0.38 }}
          style={{ font: SMALL_FONT, textAlign: "left", fillStyle: PANEL.muted }}
        />

        {groups.reduce((all, group) => all.concat(this.renderGroup(group, owned)), [])}

        <view
          text={`已收藏 ${collected} / ${allItems.length} 件`}
          position={{ x: 0.5, y: height - 0.88 }}
          size={{ width: 3.2, height: 0.42 }}
          style={{ font: SMALL_FONT, textAlign: "left", fillStyle: PANEL.muted }}
        />
        <view
          position={{ x: 3.9, y: height - 0.78 }}
          size={{ width: BAR_W, height: 0.22 }}
          bgColor={PANEL.offBg}
          border={BUTTON_BORDER}
        >
          <view
            position={{ x: 0.04, y: 0.04 }}
            size={{ width: Math.max(0, (BAR_W - 0.08) * progress), height: 0.14 }}
            bgColor={PANEL.gold}
          />
        </view>
        <view
          text="全部物品图鉴 ›"
          position={{ x: 9.2, y: height - 0.92 }}
          size={{ width: 3.8, height: 0.5 }}
          bgColor={PANEL.goldBg}
          border={BUTTON_BORDER}
          style={{ font: BUTTON_FONT, textAlign: "center", fillStyle: PANEL.gold }}
          onClick={this.onOpenCodex}
        />
      </view>
    );
  },
};
