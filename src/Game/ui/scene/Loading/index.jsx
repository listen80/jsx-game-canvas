import Progress from "./Progress";
import { PANEL, SMALL_FONT, MINI_FONT } from "../../modal/theme";
import { FONT_FAMILY } from "../../../../Engine/const/fonts";

// 加载页与标题页共用一套「海报」骨架：顶部小字、中央标题、进度条、底部提示。
// 差别只在尺度——标题缩到 56px，空出的中段给进度与状态行，加载再快也不会
// 出现「一屏大标题、底下一条小进度条」的失衡感。
// 文本对齐同标题页：position 给左上角 + size 给矩形 + style 显式写对齐，
// 不叠 align/verticalAlign（引擎两处都会偏移，叠加会算两遍）。
const TIPS = [
  "黄钥匙开黄门，蓝钥匙开蓝门，红钥匙开红门",
  "先看清怪物的攻防再决定打不打，别白白掉血",
  "金币能在商店买属性，经验可以在老人那里换",
  "走到楼梯上就能换层，上层下层各有一格",
];

const TEXT_CENTER = {
  textAlign: "center",
  textBaseline: "middle",
};

export default {
  onCreate() {
    const { width, height } = this.$config.screen;
    this.w = width;
    this.h = height;

    // 状态行整行居中；百分比由 Progress 贴在进度条右端外侧，两者不重叠
    this.status = {
      position: { x: 0, y: 6.02 },
      size: { width, height: 0.44 },
      text: "",
      style: { ...TEXT_CENTER, font: SMALL_FONT, fillStyle: PANEL.muted },
    };

    this.tipProps = {
      position: { x: 2.5, y: 8.05 },
      size: { width: width - 5, height: 0.44 },
      text: "",
      style: { ...TEXT_CENTER, font: MINI_FONT, fillStyle: "rgba(215,221,229,0.72)" },
    };
  },

  // 三点呼吸：相位错开，像塔底的一点火光在等
  renderBreath() {
    const phase = Math.floor(Date.now() / 420) % 3;
    const alpha = [0.25, 0.55, 0.9];
    return (
      <>
        {[0, 1, 2].map((index) => (
          <view
            key={index}
            text="◆"
            position={{ x: this.w / 2 - 0.75 + index * 0.6, y: 6.58 }}
            size={{ width: 0.4, height: 0.4 }}
            style={{
              ...TEXT_CENTER,
              font: `12px ${FONT_FAMILY}`,
              fillStyle: `rgba(255,209,102,${alpha[(index + phase) % 3]})`,
            }}
          ></view>
        ))}
      </>
    );
  },

  render() {
    const { w, h } = this;
    const dots = ".".repeat(1 + (Math.floor(Date.now() / 360) % 3));
    this.status.text = `正在唤醒沉睡的魔塔${dots}`;
    this.tipProps.text = TIPS[Math.floor(Date.now() / 4200) % TIPS.length];

    return (
      <>
        {/* 与标题页同一套夜空 + 石墙底 + 上下渐隐；石墙图要到中途才加载完，
            外框先兜住，最早几帧不会是纯黑一块 */}
        <view size={{ width: w, height: h }} bgColor="#04060a"></view>
        <view size={{ width: w, height: h }} bgImage="Background/blueWall"></view>
        <view size={{ width: w, height: h }} bgColor="rgba(4,6,10,0.84)"></view>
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
        <view
          position={{ x: 1.0, y: 0.45 }}
          size={{ width: w - 2, height: h - 0.9 }}
          border={{ width: 1, color: "rgba(255,209,102,0.22)" }}
        ></view>

        <view
          position={{ x: 0, y: 0.92 }}
          size={{ width: w, height: 0.45 }}
          text="T H E   T O W E R   O F   M O T A"
          style={{ ...TEXT_CENTER, font: MINI_FONT, fillStyle: "rgba(255,209,102,0.55)" }}
        ></view>

        <view
          position={{ x: 0, y: 4.3 }}
          size={{ width: w, height: 1.3 }}
          text={this.$config.title}
          style={{
            ...TEXT_CENTER,
            font: `56px ${FONT_FAMILY}`,
            fillStyle: PANEL.gold,
            shadowColor: "rgba(255,150,50,0.5)",
            shadowBlur: 18,
            shadowOffsetY: 2,
          }}
        ></view>

        {/* 标题下的短饰线，与标题页同一套语言 */}
        <view
          position={{ x: w / 2 - 1.8, y: 5.62 }}
          size={{ width: 3.6, height: 0.04 }}
          bgColor="rgba(255,209,102,0.3)"
        ></view>

        <view {...this.status}></view>
        {this.renderBreath()}
        <Progress />
        <view {...this.tipProps}></view>

        <view
          position={{ x: 0, y: h - 1.15 }}
          size={{ width: w, height: 0.4 }}
          text="二十四层 · 复刻版"
          style={{ ...TEXT_CENTER, font: MINI_FONT, fillStyle: "rgba(154,165,177,0.55)" }}
        ></view>
      </>
    );
  },
};
