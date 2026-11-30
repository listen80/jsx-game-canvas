// 渲染定位与事件命中必须用同一套对齐换算，否则「看到的按钮」和
// 「点得到的按钮」会错位。提升为模块常量，避免每个节点每帧新建对象。
export const OFFSET_ALIGN = { left: 0, center: -0.5, right: -1 };
export const OFFSET_VERTICAL_ALIGN = { top: 0, middle: -0.5, bottom: -1 };
