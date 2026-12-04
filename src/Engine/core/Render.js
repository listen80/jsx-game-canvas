import { baseStyle } from "../const/style";
import Draw from "./Draw";
import { getNodeOffset } from "../utils/layout";
import {
  isArray,
  isDisalbedElement,
  isComponent,
  isElement,
  isUndefined,
} from "../utils/type";

export default class Render extends Draw {
  constructor(config, $loader) {
    super();
    this.config = config.screen;
    this.$loader = $loader;
    this.initCanvas();
  }

  getImage(src) {
    const image = this.$loader.getResource("image")[src];
    return image;
  }

  initCanvas() {
    const { pixelRatio, el, width = 13, height = 13 } = this.config;

    const canvas = document.createElement("canvas");
    this.canvas = canvas;
    this.context = canvas.getContext("2d");

    this.canvas.width = width * pixelRatio;
    this.canvas.height = height * pixelRatio;

    const dom = document.querySelector(el || "#game") || document.body;
    dom && dom.appendChild(this.canvas);

    this.mergeStyle(baseStyle);
    this.getCanvasRenderRect();
  }

  getCanvasRenderRect() {
    const canvas = this.canvas;

    this.canvas.$offsetWidth = canvas.offsetWidth;
    this.canvas.$offsetHeight = canvas.offsetHeight;
  }

  mergeStyle(style) {
    Object.assign(this.context, style);
  }

  drawNode(node, offsetX, offsetY, offsetParent) {
    const { context } = this;
    context.save();
    // 任一子节点绘制抛错都必须 restore：Engine 帧循环会吞掉异常继续下一帧，
    // 若 state 栈只压不弹，之后的 globalAlpha/font/fillStyle 会逐帧串色并无限增长。
    try {
      const { children, props } = node;
      if (props) {
        const {
          style,
          image,
          text,
          border,
          bgImage,
          bgColor,
          lineGradient,
        } = props;

        if (style) {
          this.mergeStyle(style);
        }

        if (bgColor) {
          this.drawBackgroundColor(node, offsetX, offsetY);
        }

        if (bgImage) {
          this.drawBackgroundImage(node, offsetX, offsetY);
        }

        if (image) {
          this.drawImage(node, offsetX, offsetY);
        }

        if (text != null) {
          this.drawText(node, offsetX, offsetY, offsetParent);
        }

        if (border) {
          this.drawBorder(node, offsetX, offsetY);
        }

        if (lineGradient) {
          this.drawLineGradient(node, offsetX, offsetY);
        }
      }

      children.forEach((child) =>
        this.renderAnything(child, offsetX, offsetY, node)
      );
    } finally {
      context.restore();
    }
  }

  renderAnything(createdNode, offsetX, offsetY, offsetParent) {
    // undefined null
    // string number
    // array
    // component
    // view node
    if (isUndefined(createdNode)) {
      return;
    }
    if (isElement(createdNode)) {
      // view node
      this.renderElementNode(createdNode, offsetX, offsetY, offsetParent);
      return;
    }
    if (isDisalbedElement(createdNode)) {
      this.drawTextPrimitiv(createdNode, offsetX, offsetY, offsetParent);
      return;
    }
    if (isArray(createdNode)) {
      createdNode.forEach((child) =>
        this.renderAnything(child, offsetX, offsetY, offsetParent)
      );
      return;
    }
    if (isComponent(createdNode)) {
      this.renderAnything(createdNode.$node, offsetX, offsetY, offsetParent);
      return;
    }
  }

  renderElementNode(node, offsetX, offsetY, offsetParent) {
    // 与 EventStream 共用偏移换算，杜绝渲染位置与命中区漂移
    const rect = getNodeOffset(node.props, offsetX, offsetY);
    this.drawNode(node, rect.x, rect.y, offsetParent);
  }

  render(createdNode) {
    this.clearRect();
    this.renderAnything(createdNode, 0, 0, null);
  }
}
