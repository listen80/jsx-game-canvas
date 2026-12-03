import { OFFSET_ALIGN, OFFSET_VERTICAL_ALIGN } from "../const/align";

// 渲染与命中判定共用同一套偏移换算。
// 两边各写一份时，任何一侧漏了 align / 小数行距都会造成「看得见、点不到」。
export function getNodeOffset(props, offsetX = 0, offsetY = 0) {
  const { position, size, align = "left", verticalAlign = "top" } = props || {};
  const { x = 0, y = 0 } = position || {};
  const { width = 0, height = 0 } = size || {};

  return {
    x: offsetX + x + width * (OFFSET_ALIGN[align] ?? 0),
    y: offsetY + y + height * (OFFSET_VERTICAL_ALIGN[verticalAlign] ?? 0),
    width,
    height,
  };
}
