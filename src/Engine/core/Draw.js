export default class Draw {
  clearRect() {
    const { context } = this;
    const { canvas } = context;
    context.clearRect(0, 0, canvas.width, canvas.height);
  }

  drawImage(node, offsetX, offsetY) {
    const { pixelRatio } = this.config;
    const { props } = node;
    const { sposition = {}, spixelRatio = {}, image } = props;
    const { width = 0, height = 0 } = props.size || {};
    const { context } = this;

    const { sx = 0, sy = 0 } = sposition;
    const { swidth = width, sheight = height } = spixelRatio;
    const imgElement = this.getImage(image);

    if (imgElement) {
      // 预栅格化的矢量图集被放大到 2x 存于离屏 canvas，源坐标/源尺寸需按同倍率
      // 换算，目标矩形仍用设计坐标（由外层 setTransform 统一缩放到物理像素）。
      // 普通 PNG 图集没有该标记，倍率恒为 1，行为完全不变。
      const rasterScale = imgElement.$rasterScale || 1;
      // 整图（如存档楼层预览离屏 canvas）不是图集：源矩形取整幅，不按格切片。
      if (imgElement.$wholeImage) {
        context.drawImage(
          imgElement,
          offsetX * pixelRatio,
          offsetY * pixelRatio,
          width * pixelRatio,
          height * pixelRatio
        );
        return;
      }
      context.drawImage(
        imgElement,
        sx * pixelRatio * rasterScale,
        sy * pixelRatio * rasterScale,
        swidth * pixelRatio * rasterScale,
        sheight * pixelRatio * rasterScale,
        offsetX * pixelRatio,
        offsetY * pixelRatio,
        width * pixelRatio,
        height * pixelRatio
      );
    }
  }

  drawBorder(node, offsetX, offsetY) {
    const { pixelRatio } = this.config;
    const { context } = this;
    const { width: borderWidth, color: borderColor } = node.props.border;
    const { width = 0, height = 0 } = node.props.size || {};
    if (borderWidth) {
      context.save();
      context.lineWidth = borderWidth;
      context.beginPath();
      context.rect(
        offsetX * pixelRatio + borderWidth / 2,
        offsetY * pixelRatio + borderWidth / 2,
        width * pixelRatio - borderWidth,
        height * pixelRatio - borderWidth
      );
      context.strokeStyle = borderColor;
      context.stroke();
      context.closePath();
      context.restore();
    }
  }

  drawBackgroundImage(node, offsetX, offsetY) {
    const { pixelRatio } = this.config;
    const { context } = this;
    const bgImage = node.props.bgImage;
    const { width = 0, height = 0 } = node.props.size || {};

    if (bgImage) {
      context.save();
      try {
        context.beginPath();
        context.rect(
          offsetX * pixelRatio,
          offsetY * pixelRatio,
          width * pixelRatio,
          height * pixelRatio
        );

        const image = this.getImage(bgImage);

        if (image) {
          // 同一张图复用 pattern：原本每帧、每个背景节点都要 createPattern，
          // 实测 MT1 每帧约 5 次，纯属浪费。
          if (!this.$patternCache) {
            this.$patternCache = new WeakMap();
          }
          let pattern = this.$patternCache.get(image);
          if (!pattern) {
            pattern = context.createPattern(image, "repeat");
            // 矢量背景按 rasterScale 倍栅格化（如 3x 后单格 96px），而这里的
            // 绘制坐标系是「设计坐标」（1 格 = pixelRatio 单位）。不缩回去的话
            // 瓦片在设计坐标系里占 rasterScale×rasterScale 格，背景砖纹既不按
            // 格子对齐，1 格高的 BlueWall 边条也只能露出瓦片顶部的一截。
            // 缩回 1/rasterScale 后瓦片正好 1 格；节点原点全是整数格，天然对齐。
            const rasterScale = image.$rasterScale || 1;
            if (rasterScale !== 1) {
              pattern.setTransform(new DOMMatrix().scale(1 / rasterScale));
            }
            this.$patternCache.set(image, pattern);
          }
          context.fillStyle = pattern;
          context.fill();
          context.closePath();
        } else {
          // 缺图时只补这一张；旧代码调用无参 loadImage() 会重加载全部图片。
          this.$loader.loadImageByName?.(bgImage)?.catch(() => {});
        }
      } finally {
        // 无论图片是否就绪都要 restore：否则缺图帧会漏掉一次配对，
        // 外层 drawNode 的 restore 反而弹出这里的 save，绘制状态栈逐帧失衡。
        context.restore();
      }
    }
  }

  drawBackgroundColor(node, offsetX, offsetY) {
    const bgColor = node.props.bgColor;
    if (bgColor) {
      const { pixelRatio } = this.config;
      const { context } = this;
      const { width = 0, height = 0 } = node.props.size || {};
      context.save();
      context.beginPath();
      context.fillStyle = bgColor;
      context.rect(
        offsetX * pixelRatio,
        offsetY * pixelRatio,
        width * pixelRatio,
        height * pixelRatio
      );

      context.fill();
      context.restore();
      context.closePath();
    }
  }

  // 两种调用入口（节点 / 裸文本）共用同一套对齐与像素换算，
  // 避免两处实现漂移导致节点文字与内联文字位置不一致。
  drawTextAt(text, offsetX, offsetY, size) {
    const { context } = this;
    const { pixelRatio } = this.config;
    const { textAlign, textBaseline } = context;
    const { width = 0, height = 0 } = size || {};

    if (textAlign === "center") {
      offsetX += width / 2;
    }

    if (textBaseline === "middle") {
      offsetY += height / 2;
    }
    context.fillText(text, offsetX * pixelRatio, offsetY * pixelRatio);
  }

  drawText(node, offsetX, offsetY) {
    const { text, size } = node.props;
    this.drawTextAt(text, offsetX, offsetY, size);
  }

  drawTextPrimitiv(text, offsetX, offsetY, node) {
    this.drawTextAt(text, offsetX, offsetY, node.props.size);
  }

  drawLineGradient(node, offsetX, offsetY) {
    const { lineGradient } = node.props;
    const { pixelRatio } = this.config;

    if (lineGradient) {
      const { context } = this;
      const { width: screenWidth = 13 } = this.config;
      context.fillStyle = lineGradient;
      // 原来硬编码 2000px；按屏幕宽度算，换分辨率也不会画到画布外。
      context.fillRect(
        offsetX * pixelRatio,
        offsetY * pixelRatio,
        Math.max(0, (screenWidth - offsetX) * pixelRatio),
        // 渐变高度按一个逻辑格算，不再硬编码 32px；换 pixelRatio 也不会
        // 出现渐变只覆盖半格或溢出。
        pixelRatio
      );
    }
  }
}
