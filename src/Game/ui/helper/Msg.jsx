import { calcLength } from "../../../Engine/utils/string";
import { PANEL } from "../modal/theme";
import { FONT_FAMILY } from "../../../Engine/const/fonts";

// 提示存活时长与最多同屏条数。
// 用毫秒计时而非帧数：帧率变化时提示时长保持稳定。
const MSG_TTL_MS = 1800;
const MSG_MAX = 3;
const ROW_HEIGHT = 1;
// 提示条整体上移到画面中上方（原来是 height/2-3，正好压在主角脚下那一带），
// 给地图中心让位；同时框子加一条暖色描边 + 左侧金色竖条，深底白字更好读。
const BASE_OFFSET = 4.2;
// 提示框最大宽度（格）：再宽就会横穿过左侧状态栏的数值。
const MAX_WIDTH = 12.2;
// 弹窗打开时提示条改贴到屏幕顶端的窄横条，避免压住面板里的文字与按钮。
const MODAL_TOP = 0.12;
const MODAL_ROW = 0.86;
const MODAL_HEIGHT = 0.82;

// 弹窗是否处于打开状态：任一 Modal 的开关置真即算。
// 提示条据此切换锚点，弹窗内触发的提示（开关设置、兑换结果、导入导出）
// 依然可见，但只占顶部一条，不再盖住面板内容。
const isModalOpen = ($state) => {
  const s = $state || {};
  return Boolean(
    s.shopId ||
      s.showShopList ||
      s.showEnemyInfo ||
      s.showCompass ||
      s.showBattle ||
      s.showConfig ||
      s.showSaveSlots ||
      s.showLoadSlots ||
      s.showAbout ||
      s.showFloorInfo ||
      s.showInventory
  );
};

export default {
  onMessage(data) {
    const { height } = this.$config.screen;
    data = data + "";
    // 中文按 2 个字符宽度算，提示框随文案伸缩，避免长消息溢出。
    // 但框子最宽只到 12 格（再宽就压到左侧状态栏的数值列上），
    // 超长文案按比例缩字号，保证文字始终落在框内。
    const boxWidth = Math.min(MAX_WIDTH, Math.max(5, Math.ceil(calcLength(data) / 2) + 1));
    const textWidth = Math.max(1, boxWidth - 1);
    const fontPx = Math.max(11, Math.min(16, Math.floor((16 * (MAX_WIDTH - 1.2)) / textWidth)));
    const msg = {
      message: data,
      // 记录创建时刻，渲染时按真实时间算剩余透明度
      bornAt: Date.now(),
      messageStyle: {
        width: boxWidth,
        font: `${fontPx}px ${FONT_FAMILY}`,
        border: { width: 1, color: PANEL.toastBorder },
      },
    };
    this.messages.unshift(msg);
    // 超出上限丢掉最旧的，避免连续触发时无限堆积
    if (this.messages.length > MSG_MAX) {
      this.messages.length = MSG_MAX;
    }
    // 顶部锚点：多条时从屏幕上方依次下移，互不覆盖
    this.baseY = Math.max(0.5, height / 2 - BASE_OFFSET);
  },

  onCreate() {
    this.messages = [];
    this.baseY = 0.5;
    this.$event.on("message", this.onMessage);
  },

  onDestroy() {
    this.$event.off("message", this.onMessage);
  },

  render() {
    const now = Date.now();
    const { width } = this.$config.screen;
    this.messages = this.messages.filter((config) => now - config.bornAt < MSG_TTL_MS);
    // 面板打开 → 顶部窄条；平时仍从屏幕中上方往下排
    const modalOpen = isModalOpen(this.$state);
    const anchorY = modalOpen ? MODAL_TOP : this.baseY;
    const rowHeight = modalOpen ? MODAL_ROW : ROW_HEIGHT;
    const boxHeight = modalOpen ? MODAL_HEIGHT : 1;
    // 面板打开时顶部只有一条横幅的空间，多条会叠进面板，所以只留最新一条
    const list = modalOpen ? this.messages.slice(0, 1) : this.messages;
    return list.map((config, index) => {
      const { message, messageStyle, bornAt } = config;
      const remain = 1 - (now - bornAt) / MSG_TTL_MS;
      // 淡入淡出：开头与结尾都偏透明，中段清晰。
      // 量化到 1/24，避免每帧改 globalAlpha 触发样式抖动；
      // alpha 不变时复用上一帧的 style 对象，减少分配。
      const alpha =
        Math.round(Math.max(0, Math.min(1, remain * 1.6, (1 - remain) * 6 + 0.4)) * 24) / 24;
      if (!config.$style || config.$alpha !== alpha) {
        config.$alpha = alpha;
        config.$style = {
          globalAlpha: alpha,
        };
      }
      return (
        <view
          style={config.$style}
          align="center"
          pointerEvents="none"
          position={{ x: width / 2, y: anchorY + index * rowHeight }}
          size={{ height: boxHeight, width: messageStyle.width }}
          bgColor={PANEL.toastBg}
          border={messageStyle.border}
        >
          {/* 左侧金色竖条：提示条本身还是居中排版，竖条只做视觉锚点 */}
          <view
            position={{ x: 0, y: 0 }}
            size={{ width: 0.07, height: boxHeight }}
            bgColor={PANEL.gold}
          />
          <view
            text={message}
            position={{ x: 0, y: 0 }}
            size={{ height: boxHeight, width: messageStyle.width }}
            style={{ font: messageStyle.font, fillStyle: PANEL.toastText }}
          />
        </view>
      );
    });
  },
};
