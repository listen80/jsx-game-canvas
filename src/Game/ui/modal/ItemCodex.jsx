import { toggleShowItemCodex } from "@/events/panel";
import { isOutsidePanel } from "@/utils/modals";
import {
  PANEL,
  PANEL_BORDER,
  BUTTON_BORDER,
  ACTIVE_BORDER,
  TITLE_FONT,
  SECTION_FONT,
  BUTTON_FONT,
  LIST_FONT,
  SMALL_FONT,
} from "@/ui/modal/theme";

const WIDTH = 14;
const COLS = 2;
const ROWS = 4;
const PAGE_SIZE = COLS * ROWS;
// 左右边距与列间距同宽（三等分）：2 张卡片 + 3 个间距撑满面板宽。
const GAP = 0.5;
const CARD_W = (WIDTH - 3 * GAP) / COLS;
const ROW_H = 0.8;
const ICON = 0.62;
// 翻页按钮三等分：3 个按钮 + 2 个间距撑满内容宽。
const PAGER_BTN = (WIDTH - 1 - 2 * GAP) / 3;
// 翻页动画时长（ms）：内容淡入并向翻页方向轻微滑入。
const PAGE_ANIM_MS = 180;

// 图鉴排序：关键道具在前，成长装备次之，钥匙最后；组内按图集行序。
const TYPE_ORDER = { special: 0, update: 1, normal: 2 };

export default {
  onClose(e) {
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
      this.$event.emit(toggleShowItemCodex);
    }
  },

  rebuild(meta) {
    // 图集行序按表内键下标取（记录里不再存冗余 sy）；同类型内保持表内原顺序。
    this.allItems = Object.keys(meta || {}).map((id, row) => ({ id, ...meta[id], row }))
      .sort((a, b) => {
        const order = (TYPE_ORDER[a.type] ?? 9) - (TYPE_ORDER[b.type] ?? 9);
        return order !== 0 ? order : a.row - b.row;
      });
  },

  onCreate() {
    this.page = 0;
    // 翻页动画：dir 记录方向，start 记录起始时间戳；初始无需动画。
    this.pageAnim = { dir: 1, start: 0 };
  },

  onPager(e) {
    e.cancelBubble = true;
    const dir = e.props?.pageDir;
    if (!dir) {
      return;
    }
    const pages = Math.max(1, Math.ceil(this.allItems.length / PAGE_SIZE));
    const next = Math.min(pages - 1, Math.max(0, this.page + dir));
    if (next === this.page) {
      return;
    }
    this.page = next;
    this.pageAnim = { dir, start: performance.now() };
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
          sposition={{ sy: item.row }}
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

  render() {
    const save = this.$state.save;
    const owned = save.items || {};
    const meta = this.$loader.getResource("sprites").items || {};
    if (!this.allItems) {
      this.rebuild(meta);
    }
    const total = this.allItems.length;
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    if (this.page > pages - 1) {
      this.page = pages - 1;
    }
    const start = this.page * PAGE_SIZE;
    const slice = this.allItems.slice(start, start + PAGE_SIZE);

    // 翻页补间：0→1 缓入，内容向翻页方向轻微滑入并淡入。
    const elapsed = this.pageAnim.start ? performance.now() - this.pageAnim.start : PAGE_ANIM_MS;
    const p = Math.min(1, elapsed / PAGE_ANIM_MS);
    const ease = 1 - (1 - p) * (1 - p);
    const offset = (1 - ease) * this.pageAnim.dir * 1.1;
    const alpha = 0.3 + 0.7 * ease;

    const collected = this.allItems.filter((item) => (owned[item.id] || 0) > 0).length;
    const progress = total ? collected / total : 0;
    const canPrev = this.page > 0;
    const canNext = this.page < pages - 1;

    // 底部只留「收藏统计」一行；面板高度随内容封顶。
    const height = 7.2;
    // 供 onPanelClick 复算面板矩形（见 isOutsidePanel）
    this.panelSize = { width: WIDTH, height };
    const BAR_W = 7.2;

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
            text="物品图鉴"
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
          text="未获得的物品以灰色显示 · 钥匙/宝石/药水等拾取即生效，不占用随身栏"
          position={{ x: 0.5, y: 1.08 }}
          size={{ width: WIDTH - 1, height: 0.38 }}
          style={{ font: SMALL_FONT, textAlign: "left", fillStyle: PANEL.muted }}
        />

        <view position={{ x: 0.5, y: 1.62 }} style={{ globalAlpha: alpha }}>
          {slice.map((item, index) => {
            const col = index % COLS;
            const row = Math.floor(index / COLS);
            return this.renderItem(
              col * (CARD_W + GAP),
              row * ROW_H,
              item,
              owned[item.id] || 0,
            );
          })}
        </view>

        {/* 翻页导航：左右按钮 + 中间页码，三等分对齐 */}
        <view position={{ x: 0.5, y: 5.15 }} size={{ width: WIDTH - 1, height: 0.7 }}>
          <view
            text="‹ 上一页"
            pageDir={-1}
            position={{ x: 0, y: 0.05 }}
            size={{ width: PAGER_BTN, height: 0.6 }}
            bgColor={canPrev ? PANEL.goldBg : PANEL.offBg}
            border={canPrev ? ACTIVE_BORDER : BUTTON_BORDER}
            style={{ font: SMALL_FONT, textAlign: "center", fillStyle: canPrev ? PANEL.gold : PANEL.muted }}
            onClick={this.onPager}
          />
          <view
            text={`第 ${this.page + 1} / ${pages} 页`}
            position={{ x: PAGER_BTN + GAP, y: 0.05 }}
            size={{ width: PAGER_BTN, height: 0.6 }}
            style={{ font: LIST_FONT, textAlign: "center", fillStyle: PANEL.muted }}
          />
          <view
            text="下一页 ›"
            pageDir={1}
            position={{ x: 2 * (PAGER_BTN + GAP), y: 0.05 }}
            size={{ width: PAGER_BTN, height: 0.6 }}
            bgColor={canNext ? PANEL.goldBg : PANEL.offBg}
            border={canNext ? ACTIVE_BORDER : BUTTON_BORDER}
            style={{ font: SMALL_FONT, textAlign: "center", fillStyle: canNext ? PANEL.gold : PANEL.muted }}
            onClick={this.onPager}
          />
        </view>

        <view
          text={`已收藏 ${collected} / ${total} 件`}
          position={{ x: 0.75, y: 6.35 }}
          size={{ width: 4.6, height: 0.42 }}
          style={{ font: SMALL_FONT, textAlign: "left", fillStyle: PANEL.muted }}
        />
        <view
          position={{ x: 5.6, y: 6.45 }}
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
      </view>
    );
  },
};
