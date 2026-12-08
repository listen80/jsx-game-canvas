import { PANEL, MINI_FONT } from "../../modal/theme";
import { FONT_FAMILY } from "../../../../Engine/const/fonts";

// 加载进度条：金色填充 + 右端一点高光 + 右上方百分比。
// 宽度/高度都按格算，由 config.screen 决定，不写死像素。
// 与加载页新版构图配套：条更细更长（9 格 × 0.22 格），两端各一颗小菱形，
// 让它在深色背景上更像一条「点亮的刻度」而不是一块灰条。
const TEXT_CENTER = {
  textAlign: "center",
  textBaseline: "middle",
};

export default {
  onCreate() {
    const { width } = this.$config.screen;
    this.barW = 9;
    this.barH = 0.22;
    const barTop = 7.25;

    this.bar = {
      position: { x: width / 2, y: barTop },
      size: { width: this.barW, height: this.barH },
      align: "center",
      bgColor: "rgba(255,255,255,0.05)",
      border: { width: 1, color: "rgba(255,209,102,0.28)" },
    };

    // 填充没有 border，宽度从 0 长到 barW；1px 的外框会吃掉一点，
    // 这里把上限收 0.04，贴边时不会盖住金线。
    this.fill = {
      position: { x: 0, y: 0 },
      size: { width: 0, height: this.barH },
      bgColor: PANEL.gold,
    };

    this.head = {
      position: { x: 0, y: 0 },
      size: { width: 0.05, height: this.barH },
      bgColor: "rgba(255,246,214,0.95)",
    };

    // 百分比贴在进度条右端外侧，垂直方向与条对齐，不跟上下两行文字抢位置
    this.percent = {
      position: { x: width / 2 + this.barW / 2 + 0.12, y: barTop - 0.13 },
      size: { width: 1.4, height: 0.5 },
      text: "0%",
      style: { ...TEXT_CENTER, textAlign: "left", font: MINI_FONT, fillStyle: PANEL.gold },
    };

    this.capStone = {
      size: { width: 0.4, height: 0.4 },
      text: "◆",
      style: { ...TEXT_CENTER, font: `11px ${FONT_FAMILY}`, fillStyle: "rgba(255,209,102,0.55)" },
    };
  },

  value() {
    const { $loader } = this;
    const rate = $loader.total ? $loader.loaded / $loader.total : 0;
    return Math.max(0, Math.min(1, rate));
  },

  render() {
    const rate = this.value();
    const width = this.barW - 0.04;
    this.fill.size.width = width * rate;
    this.head.position.x = Math.max(0, width * rate - 0.05);
    this.percent.text = `${Math.round(rate * 100)}%`;
    const left = this.$config.screen.width / 2 - this.barW / 2;
    const capY = 7.25 - 0.09;

    return (
      <>
        <view {...this.percent}></view>
        <view
          text={this.capStone.text}
          position={{ x: left - 0.62, y: capY }}
          size={this.capStone.size}
          style={this.capStone.style}
        ></view>
        <view
          text={this.capStone.text}
          position={{ x: left + this.barW + 0.22, y: capY }}
          size={this.capStone.size}
          style={this.capStone.style}
        ></view>
        <view {...this.bar}>
          <view {...this.fill}></view>
          {rate > 0.04 ? <view {...this.head}></view> : null}
        </view>
      </>
    );
  },
};
