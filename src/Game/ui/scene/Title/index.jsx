import Select from "@/components/Base/Select";
import { hasAnySave } from "@/utils/save";
import {
  PANEL,
  BUTTON_FONT,
  SMALL_FONT,
  MINI_FONT,
} from "@/ui/modal/theme";
import { FONT_FAMILY } from "../../../../Engine";

// 标题页按「一张海报」的思路排：顶部小字 → 巨大标题 → 副标题 → 菜单
// → 中缝分隔线 → 道具带 → 底部操作提示。
// 左右两名 boss 做对称构图（血影左下、魔龙右上），中间留白给标题与菜单，
// 视觉重心落在中轴，不再两边都挤在菜单高度上。
//
// 文本对齐约定（引擎行为）：getNodeOffset 只在 align/verticalAlign 上偏移，
// drawTextAt 又只在 textAlign/textBaseline 上偏移，两边同时设置会偏移两次。
// 因此这里统一「position 给矩形左上角 + size 给矩形尺寸 + style 里显式写
// textAlign/textBaseline」，不再叠 align，避免居中算两遍。
const TEXT_CENTER = {
  textAlign: "center",
  textBaseline: "middle",
};

export default {
  onCreate() {
    const { width, height } = this.$config.screen;
    this.w = width;
    this.h = height;

    // 左右装饰：血影站在左、魔龙悬在右，都是游戏内真实 boss 图元
    const sprites = this.$loader.getResource("sprites") || {};
    const bossOrder = sprites.boss ? Object.keys(sprites.boss) : [];
    this.dragon = sprites.boss && sprites.boss.magicDragon;
    this.octopus = sprites.boss && sprites.boss.octopus;
    // 图集行序按表内键下标取（记录里不再存冗余 sy）
    this.dragonRow = Math.max(0, bossOrder.indexOf("magicDragon"));
    this.octopusRow = Math.max(0, bossOrder.indexOf("octopus"));
    // 道具带只挑有图元的，缺图元时自动跳过，不会出现空格子；只摆关键剧情道具，不标名称文字
    const itemsOrder = sprites.items ? Object.keys(sprites.items) : [];
    this.items = ["book", "cross", "compass", "pickaxe", "holyWater"]
      .map((id) => ({
        id,
        sprite: sprites.items && sprites.items[id],
        row: Math.max(0, itemsOrder.indexOf(id)),
      }))
      .filter((item) => item.sprite);

    // 菜单：比旧版更宽更高（7 格 × 1 格），20px 快乐体，和巨大标题配得上
    this.menuW = 7;
    this.menuH = 1;
    this.menuGap = 0.42;
    // verticalAlign middle 会把整个菜单块以 menuY 为中线，所以给的是块中心
    this.menuY = 7.2;
    this.menu = {
      position: { x: width / 2, y: this.menuY },
      size: { width: this.menuW, height: this.menuH * 2 + this.menuGap },
      align: "center",
      verticalAlign: "middle",
      optionSize: {
        width: this.menuW,
        height: this.menuH,
        gap: this.menuGap,
        font: `20px ${FONT_FAMILY}`,
      },
      options: [
        { text: "开 始 冒 险", event: "startGame" },
        { text: "继 续 前 进", event: "loadGame" },
      ],
    };

    this.style = { font: BUTTON_FONT };
    this.index = hasAnySave() ? 1 : 0;
    // 玩家一旦用方向键选过，就别再被「有没有存档」的轮询把高亮拉回去
    this.userPicked = false;
    this.checkedAt = 0;

    // 标题页没有 Floor，键盘事件走不到地图逻辑；
    // 挂一个引用给 keyboard.js，方向键/回车才在标题页有语义。
    this.$state.titleRef = this;
  },

  onDestroy() {
    if (this.$state.titleRef === this) {
      this.$state.titleRef = null;
    }
  },

  // 存档存在与否会随「存/读档、清除槽位」变化。localStorage 读取有成本，
  // 每帧都读不划算，这里按 500ms 节流刷新一次即可。
  refreshDefaultIndex() {
    if (this.userPicked) {
      return;
    }
    const now = Date.now();
    if (now - this.checkedAt < 500) {
      return;
    }
    this.checkedAt = now;
    this.index = hasAnySave() ? 1 : 0;
  },

  moveSelection(delta) {
    const total = this.menu.options.length;
    this.userPicked = true;
    this.index = (this.index + delta + total) % total;
    return this.index;
  },

  confirm() {
    const option = this.menu.options[this.index];
    if (option && option.event) {
      this.$event.emit(option.event);
      return true;
    }
    return false;
  },

  onConfirm({ event }) {
    if (event) {
      this.$event.emit(event);
    }
  },

  // 单行置中文字的公共属性：整屏宽一行，垂直中线落在 y + height/2
  centeredLine(y, height) {
    return {
      position: { x: 0, y },
      size: { width: this.w, height },
    };
  },

  // 标题两侧的短饰线：只延到字外侧，不压「魔塔」两个字
  renderTitleFlourish() {
    const y = 4.62;
    const diamond = (x, dy) => (
      <view
        text="◆"
        position={{ x, y: y + dy }}
        size={{ width: 0.4, height: 0.4 }}
        style={{ ...TEXT_CENTER, font: `11px ${FONT_FAMILY}`, fillStyle: "rgba(255,209,102,0.75)" }}
      ></view>
    );
    return (
      <>
        <view
          position={{ x: 6.5, y }}
          size={{ width: 2.1, height: 0.05 }}
          bgColor="rgba(255,209,102,0.42)"
        ></view>
        <view
          position={{ x: 14.4, y }}
          size={{ width: 2.1, height: 0.05 }}
          bgColor="rgba(255,209,102,0.42)"
        ></view>
        {diamond(6.05, -0.18)}
        {diamond(16.55, -0.18)}
      </>
    );
  },

  renderDecor() {
    const { dragon, octopus, items } = this;
    // boss 一帧 3×3 格，sy 行序要按帧尺寸 ×3 换算，否则第二只 boss（血影）会抽到魔龙的第一帧。
    const bossScale = 3;
    // 道具带：1.15 格图标，间距 1.7，整体居中在 y=9.7
    const icon = 1.15;
    const step = 1.7;
    const total = items.length * icon + (items.length - 1) * (step - icon);
    const startX = this.w / 2 - total / 2;
    const delta = 6;
    return (
      <>
        {/* 血影（左）：与魔龙同属 boss 图集，一帧 3×3 格；素材主体偏上，略下移让触手底贴近魔龙脚底 */}
        {octopus ? (
          <view
            image="boss"
            position={{ x: 10 - delta, y: 5.5 }}
            size={{ width: 3, height: 3 }}
            sposition={{ sx: octopus.sx || 0, sy: this.octopusRow * bossScale }}
            spixelRatio={{ swidth: bossScale, sheight: bossScale }}
            style={{ globalAlpha: 0.92 }}
          ></view>
        ) : null}

        {/* 魔龙（右）：图集里一帧 3×3 格，按原生尺寸摆，与血影左右对称、脚底对齐 */}
        {dragon ? (
          <view
            image="boss"
            position={{ x: 10 + delta, y: 5.5 }}
            size={{ width: 3, height: 3 }}
            sposition={{ sx: dragon.sx || 0, sy: this.dragonRow * bossScale }}
            spixelRatio={{ swidth: bossScale, sheight: bossScale }}
            style={{ globalAlpha: 0.92 }}
          ></view>
        ) : null}

        {items.map((item, index) => (
          <view
            key={item.id}
            image="items"
            position={{ x: startX + index * step, y: 9.7 }}
            size={{ width: icon, height: icon }}
            sposition={{ sx: 0, sy: item.row }}
            spixelRatio={{ swidth: 1, sheight: 1 }}
            style={{ globalAlpha: 0.95 }}
          ></view>
        ))}
      </>
    );
  },

  render() {
    this.refreshDefaultIndex();
    this.menu.activeIndex = this.index;
    const { w, h } = this;

    return (
      <>
        {/* 底：近黑夜空 + 石墙暗纹 + 上下渐隐，做出「从塔底往上望」的纵深 */}
        <view size={{ width: w, height: h }} bgColor="#04060a"></view>
        <view size={{ width: w, height: h }} bgColor="rgba(4,6,10,0.78)"></view>
        <view
          position={{ x: 0, y: 0 }}
          size={{ width: w, height: 3.2 }}
          bgColor="rgba(0,0,0,0.55)"
        ></view>
        <view
          position={{ x: 0, y: h - 2.6 }}
          size={{ width: w, height: 2.6 }}
          bgColor="rgba(0,0,0,0.45)"
        ></view>

        {/* 外框 + 内细线 */}
        <view
          position={{ x: 1.0, y: 0.45 }}
          size={{ width: w - 2, height: h - 0.9 }}
          border={{ width: 2, color: "rgba(255,209,102,0.34)" }}
          bgColor="rgba(8,11,17,0.5)"
        ></view>
        <view
          position={{ x: 1.3, y: 0.72 }}
          size={{ width: w - 2.6, height: h - 1.44 }}
          border={{ width: 1, color: "rgba(255,255,255,0.08)" }}
        ></view>
        {/* 四角菱形：比小方点更像古籍书页的压角 */}
        {[
          { x: 0.62, y: 0.08 },
          { x: w - 1.02, y: 0.08 },
          { x: 0.62, y: h - 0.48 },
          { x: w - 1.02, y: h - 0.48 },
        ].map((corner, index) => (
          <view
            key={index}
            text="◆"
            position={corner}
            size={{ width: 0.4, height: 0.4 }}
            style={{ ...TEXT_CENTER, font: `11px ${FONT_FAMILY}`, fillStyle: "rgba(255,209,102,0.8)" }}
          ></view>
        ))}

        {/* 顶部小字：先给一个「这是哪款游戏」的横向标识 */}
        <view
          {...this.centeredLine(0.92, 0.45)}
          text="T H E   T O W E R   O F   M O T A"
          style={{
            ...TEXT_CENTER,
            font: MINI_FONT,
            fillStyle: "rgba(255,209,102,0.55)",
          }}
        ></view>

        {/* 大标题：整屏宽居中；84px 让字脚不压到下面的饰线与副标题 */}
        <view
          {...this.centeredLine(1.45, 3)}
          text={this.$config.title}
          style={{
            ...TEXT_CENTER,
            font: `84px ${FONT_FAMILY}`,
            fillStyle: PANEL.gold,
            shadowColor: "rgba(255,150,50,0.6)",
            shadowBlur: 26,
            shadowOffsetY: 3,
          }}
        ></view>

        {this.renderTitleFlourish()}

        {/* 副标题：与标题拉开一层呼吸 */}
        <view
          {...this.centeredLine(5.15, 0.5)}
          text="二十四层 · 复刻版"
          style={{ ...TEXT_CENTER, font: SMALL_FONT, fillStyle: PANEL.muted }}
        ></view>

        {this.renderDecor()}

        <Select {...this.menu} style={this.style} onConfirm={this.onConfirm}></Select>

        {/* 中缝分隔线：把菜单 / 道具带 / 提示压到下半部 */}
        <view
          position={{ x: 1.6, y: 9.18 }}
          size={{ width: w - 3.2, height: 0.04 }}
          bgColor="rgba(255,209,102,0.22)"
        ></view>
      </>
    );
  },
};
