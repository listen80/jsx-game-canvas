// 轻量粒子层：坐标用地图格，绘制交给宿主图层（节点 props.particleLayer）。
// 地图容器内的元素（图块、人物、粒子）都在同一坐标系里，粒子因此不会
// 盖到对话、弹窗、消息这些后渲染的上层 UI 上。
// 只做加色小方块，不引入图片资源，避免拖慢 60fps。
const MAX_PARTICLES = 200;

export default class Particles {
  constructor() {
    this.items = [];
  }

  emit(x, y, options = {}) {
    const {
      count = 8,
      color = "#ffd54a",
      speed = 1.6,
      life = 420,
      size = 0.12,
      gravity = 0,
    } = options;
    for (let i = 0; i < count && this.items.length < MAX_PARTICLES; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const v = speed * (0.5 + Math.random() * 0.6);
      this.items.push({
        x: x + 0.5,
        y: y + 0.5,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v,
        life,
        maxLife: life,
        color,
        size,
        gravity,
      });
    }
  }

  update(deltaMs) {
    const dt = Math.min(deltaMs, 100) / 1000;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const p = this.items[i];
      p.life -= deltaMs;
      if (p.life <= 0) {
        this.items.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
    }
  }

  // 粒子坐标与地图图块同一坐标系（格）。offsetX/offsetY 是承载图层
  // （地图容器）在屏幕上的格偏移，必须叠加——否则整簇粒子会整体偏左 5 格。
  draw(context, pixelRatio, offsetX = 0, offsetY = 0) {
    if (!this.items.length) {
      return;
    }
    context.save();
    for (const p of this.items) {
      context.globalAlpha = Math.max(0, p.life / p.maxLife);
      context.fillStyle = p.color;
      const s = Math.max(1, p.size * pixelRatio);
      context.fillRect(
        (offsetX + p.x) * pixelRatio - s / 2,
        (offsetY + p.y) * pixelRatio - s / 2,
        s,
        s
      );
    }
    context.restore();
  }

  clear() {
    this.items = [];
  }
}
