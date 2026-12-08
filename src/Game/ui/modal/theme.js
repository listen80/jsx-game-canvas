// 全局唯一视觉语言：深色面板 + 金色标题/数值 + 浅色文字 + 细边框。
// 弹窗、场景、游戏内 HUD、提示条全部从这里取色与字号，避免各处写死导致风格漂移。
// 引擎把 style 直接赋给 Canvas 上下文，所以颜色用 CSS 字符串、对齐用 textAlign。
import { FONT_FAMILY } from "../../../Engine/const/fonts"

export const PANEL = {
  panel: "#0d1017",
  header: "rgba(255,255,255,0.10)",
  line: "rgba(255,255,255,0.18)",
  divider: "rgba(255,255,255,0.45)",
  stripe: "rgba(255,255,255,0.035)",
  gold: "#ffd166",
  goldBg: "rgba(255,209,102,0.18)",
  text: "#d7dde5",
  muted: "#9aa5b1",
  on: "#8ce99a",
  onBg: "rgba(140,233,154,0.16)",
  off: "#adb5bd",
  offBg: "rgba(255,255,255,0.05)",
  emptyBg: "rgba(255,255,255,0.03)",
  danger: "#ff8787",
  dangerBg: "rgba(255,135,135,0.12)",
  // HUD 与提示条叠在地图上，用带透明度的面板色，既统一又不完全遮住画面
  hudBg: "rgba(13,16,23,0.78)",
  // 提示条要在地图/面板上都读得清：底更实、加一条暖色描边
  toastBg: "rgba(8,10,15,0.95)",
  toastBorder: "rgba(255,209,102,0.45)",
  toastText: "#ffffff",
  overlay: "rgba(0,0,0,0.5)",
};

// 主框 / 分区条 / 按钮的边框规格，避免各弹窗各自写 {width,color} 漂移。
export const PANEL_BORDER = { width: 2, color: PANEL.divider };
export const BUTTON_BORDER = { width: 1, color: PANEL.line };
export const ACTIVE_BORDER = { width: 1, color: PANEL.gold };
export const ON_BORDER = { width: 1, color: PANEL.on };
export const OFF_BORDER = { width: 1, color: PANEL.off };

// 字号统一表：组件只引用常量，不再出现 13px/14px/16px/24px 等散落写法。
export const SMALL_FONT = `13px ${FONT_FAMILY}`;
export const MINI_FONT = `12px ${FONT_FAMILY}`;
export const LIST_FONT = `14px ${FONT_FAMILY}`;
export const SECTION_FONT = `15px ${FONT_FAMILY}`;
export const BUTTON_FONT = `16px ${FONT_FAMILY}`;
export const DIALOG_FONT = `20px ${FONT_FAMILY}`;
export const TITLE_FONT = `20px ${FONT_FAMILY}`;
export const HUD_FONT = `24px ${FONT_FAMILY}`;
export const HUD_FONT_SM = `16px ${FONT_FAMILY}`;
export const MOVIE_FONT = `25px ${FONT_FAMILY}`;
export const SCENE_FONT = `64px ${FONT_FAMILY}`;
export const HERO_FONT = `128px ${FONT_FAMILY}`;
