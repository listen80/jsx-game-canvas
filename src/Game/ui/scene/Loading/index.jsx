import Progress from "./Progress";
import { PANEL, SCENE_FONT, SMALL_FONT, MINI_FONT } from "../../modal/theme";

// 加载页不再是干巴巴一个「Loading」：
// 面板 = 标题 + 一行状态（带跳动省略号）+ 金色进度条 + 每 4 秒换一条的玩法提示。
// 底纹与标题页一致，加载结束切到标题页时不会闪一下。
const TIPS = [
  "黄钥匙开黄门，蓝钥匙开蓝门，红钥匙开红门",
  "先看清怪物的攻防再决定打不打，别白白掉血",
  "金币能在商店买属性，经验可以在老人那里换",
  "走到楼梯上就能换层，上层下层各有一格",
];

export default {
  onCreate() {
    const { width, height } = this.$config.screen;
    this.w = width;
    this.h = height;

    // 状态行整行居中；百分比由 Progress 贴在进度条右端外侧，两者不重叠
    this.status = {
      position: { x: width / 2, y: 5.95 },
      size: { width: 6.6, height: 0.44 },
      align: "center",
      text: "",
      style: { font: SMALL_FONT, fillStyle: PANEL.muted },
    };

    this.tipProps = {
      position: { x: width / 2, y: 7.55 },
      size: { width: 10.4, height: 0.44 },
      align: "center",
      text: "",
      style: { font: MINI_FONT, fillStyle: "rgba(215,221,229,0.75)" },
    };
  },

  render() {
    const { w, h } = this;
    const dots = ".".repeat(1 + (Math.floor(Date.now() / 360) % 3));
    this.status.text = `正在唤醒沉睡的魔塔${dots}`;
    this.tipProps.text = TIPS[Math.floor(Date.now() / 4200) % TIPS.length];

    return (
      <>
        {/* 与标题页同一套夜空 + 石墙底；石墙图要到中途才加载完，
            外面先套一圈细金框，最早那几帧也不会是一块纯黑 */}
        <view size={{ width: w, height: h }} bgColor="#04060a"></view>
        <view size={{ width: w, height: h }} bgImage="Background/blueWall.png"></view>
        <view size={{ width: w, height: h }} bgColor="rgba(4,6,10,0.84)"></view>
        <view
          position={{ x: 1.2, y: 0.5 }}
          size={{ width: w - 2.4, height: h - 1 }}
          border={{ width: 1, color: "rgba(255,209,102,0.22)" }}
        ></view>

        {/* 居中面板：外框 + 内细线 */}
        <view
          position={{ x: 6.0, y: 3.85 }}
          size={{ width: 11, height: 4.75 }}
          border={{ width: 2, color: "rgba(255,209,102,0.36)" }}
          bgColor="rgba(8,11,17,0.62)"
        ></view>
        <view
          position={{ x: 6.3, y: 4.15 }}
          size={{ width: 10.4, height: 4.15 }}
          border={{ width: 1, color: "rgba(255,255,255,0.09)" }}
        ></view>

        <view
          text={this.$config.title}
          position={{ x: 6.0, y: 4.0 }}
          size={{ width: 11, height: 1.6 }}
          style={{
            font: SCENE_FONT,
            fillStyle: PANEL.gold,
            shadowColor: "rgba(255,150,50,0.5)",
            shadowBlur: 18,
            shadowOffsetY: 2,
          }}
        ></view>

        <view {...this.status}></view>
        <Progress />
        <view {...this.tipProps}></view>
      </>
    );
  },
};
