import Select from "@/components/Base/Select";
import { hasAnySave } from "@/utils/save";
import {
  PANEL,
  BUTTON_FONT,
  SMALL_FONT,
  MINI_FONT,
} from "../../modal/theme";

// 背景石墙铺满整屏；金色外框 + 内细线做「古堡大门」的感觉，
// 中间是标题、菜单，左右各站一个角色做构图，下方一条道具带做点缀。
// 坐标全部按 config.screen 的格数换算，换分辨率不用重排。
// 注意：position 只放 x/y，宽高一律走 size —— 引擎的居中（align=center /
// textBaseline=middle）是按 size 的宽高偏移的，写进 position 会被直接忽略。
export default {
  onCreate() {
    const { width, height } = this.$config.screen;
    this.w = width;
    this.h = height;

    // 左右装饰：主角站在左、魔龙站在右，都是游戏内真实图元
    const sprites = this.$loader.getResource("sprites") || {};
    this.dragon = sprites.boss && sprites.boss.magicDragon;
    // 道具带只挑有图元的，缺图元时自动跳过，不会出现空格子
    this.items = ["yellowKey", "blueKey", "redKey", "redJewel", "blueJewel"]
      .map((id) => ({ id, sprite: sprites.items && sprites.items[id] }))
      .filter((item) => item.sprite);

    this.menu = {
      position: { x: width / 2, y: 7.35 },
      size: { width: 5.6, height: 3.2 },
      align: "center",
      verticalAlign: "middle",
      optionSize: { width: 5.6, height: 1.15, gap: 0.42 },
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

  renderDecor() {
    const { dragon, items } = this;
    // 道具带：0.75 格图标，间距 1.15，整体居中在 y=9.9
    const icon = 0.75;
    const step = 1.15;
    const total = items.length * icon + (items.length - 1) * (step - icon);
    const startX = this.w / 2 - total / 2;
    return (
      <>
        {/* 主角：2 格，底座一条金线，像站在台阶上 */}
        <view
          image="Characters/hero.png"
          position={{ x: 4.55, y: 5.95 }}
          size={{ width: 2, height: 2 }}
          sposition={{ sx: 0, sy: 0 }}
          spixelRatio={{ swidth: 1, sheight: 1 }}
        ></view>
        <view
          position={{ x: 4.2, y: 8.03 }}
          size={{ width: 2.7, height: 0.05 }}
          bgColor="rgba(255,209,102,0.45)"
        ></view>

        {/* 魔龙：图集里一帧 3×3 格，按原生尺寸摆，别再放大 */}
        {dragon ? (
          <view
            image="boss"
            position={{ x: 16.4, y: 5.9 }}
            size={{ width: 3, height: 3 }}
            sposition={{ sx: dragon.sx || 0, sy: dragon.sy || 0 }}
            spixelRatio={{ swidth: 3, sheight: 3 }}
          ></view>
        ) : null}

        {items.map((item, index) => (
          <view
            key={item.id}
            image="items"
            position={{ x: startX + index * step, y: 9.9 }}
            size={{ width: icon, height: icon }}
            sposition={{ sx: 0, sy: item.sprite.sy || 0 }}
            spixelRatio={{ swidth: 1, sheight: 1 }}
            style={{ globalAlpha: 0.9 }}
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
        {/* 底：近黑的夜空 + 石墙纹理（压一层黑，只留暗纹） */}
        <view size={{ width: w, height: h }} bgColor="#04060a"></view>
        <view size={{ width: w, height: h }} bgImage="Background/blueWall.png"></view>
        <view size={{ width: w, height: h }} bgColor="rgba(4,6,10,0.80)"></view>

        {/* 外框 + 内细线 + 四角金钉 */}
        <view
          position={{ x: 1.2, y: 0.5 }}
          size={{ width: w - 2.4, height: h - 1 }}
          border={{ width: 2, color: "rgba(255,209,102,0.36)" }}
          bgColor="rgba(8,11,17,0.55)"
        ></view>
        <view
          position={{ x: 1.55, y: 0.85 }}
          size={{ width: w - 3.1, height: h - 1.7 }}
          border={{ width: 1, color: "rgba(255,255,255,0.09)" }}
        ></view>
        {[
          { x: 1.34, y: 0.64 },
          { x: w - 1.54, y: 0.64 },
          { x: 1.34, y: h - 0.84 },
          { x: w - 1.54, y: h - 0.84 },
        ].map((corner, index) => (
          <view
            key={index}
            position={corner}
            size={{ width: 0.16, height: 0.16 }}
            bgColor="rgba(255,209,102,0.75)"
          ></view>
        ))}

        {/* 标题：112px 行楷 + 暖色外发光。行楷字脚会比字号再往下探一点，
            所以下面不再压通栏金线，改用「── 副标题 ──」的短饰线，避免穿字 */}
        <view
          text={this.$config.title}
          position={{ x: 5.5, y: 0.8 }}
          size={{ width: 12, height: 3.5 }}
          style={{
            font: "112px 楷体",
            fillStyle: PANEL.gold,
            shadowColor: "rgba(255,150,50,0.55)",
            shadowBlur: 26,
            shadowOffsetY: 3,
          }}
        ></view>

        {/* 副标题：上面一颗小菱形做分隔。不画通栏读线/两侧饰线——
            楷体的字距比字号宽，横线很容易压在字上，反而难看 */}
        <view
          text="◆"
          position={{ x: 11.0, y: 4.58 }}
          size={{ width: 1, height: 0.36 }}
          style={{ font: "14px 楷体", fillStyle: "rgba(255,209,102,0.85)" }}
        ></view>
        <view
          text="二十四层 · 复刻版"
          position={{ x: 5.5, y: 4.92 }}
          size={{ width: 12, height: 0.5 }}
          style={{ font: SMALL_FONT, fillStyle: PANEL.muted }}
        ></view>

        {this.renderDecor()}

        <Select {...this.menu} style={this.style} onConfirm={this.onConfirm}></Select>

        {/* 底部操作提示 */}
        <view
          text="↑ ↓ 选择 · 回车确认 · 点击亦可"
          position={{ x: 5.5, y: 11.1 }}
          size={{ width: 12, height: 0.45 }}
          style={{ font: MINI_FONT, fillStyle: PANEL.muted }}
        ></view>
      </>
    );
  },
};
