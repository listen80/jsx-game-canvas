import { eventVisible } from "@/utils/mapBlocks";
import { transform } from "@/ui/event/EventBlock";

// 图集几何：与 spriteLayout 一致，boss 单格 3x3，其余 1x1。
const CELL = 32;
const BOSS_CELL = 96;

// 复刻 Render.getImage：按 裸 key → Image/ → Sprite/ 顺序取图集元素。
function getImage(loader, image) {
  const table = (loader.getResource("image") || {});
  return table[image] || table[`Image/${image}`] || table[`Sprite/${image}`];
}

// 取一格图块在图集里的源切片几何（含矢量栅格化倍率换算）。
function sliceGeometry(img, data) {
  const rs = img.$rasterScale || 1;
  const frameScale = data.frameScale || 1;
  const cell = data.type === "boss" ? BOSS_CELL : CELL;
  const sw = (data.spixelRatio && data.spixelRatio.swidth) || frameScale;
  const sh = (data.spixelRatio && data.spixelRatio.sheight) || frameScale;
  return {
    rs,
    srcX: 0,
    srcY: (data.sy || 0) * cell * rs,
    srcW: sw * cell * rs,
    srcH: sh * cell * rs,
    txW: sw,
    txH: sh,
  };
}

// 按存档快照把所在楼层栅格化成一张离屏小图（内存内，不写入存档 / 本地存储）。
// 图集尚未就绪时返回 null，调用方下一帧重试。
export function renderSavePreview(loader, save, tilePx = 16) {
  const maps = loader.getResource("maps") || {};
  const map = maps[save.mapId];
  if (!map) {
    return null;
  }
  const width = map.width || 11;
  const height = map.height || 11;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * tilePx));
  canvas.height = Math.max(1, Math.round(height * tilePx));
  const ctx = canvas.getContext("2d");

  const previewState = { save };
  const destroyed = save.mapsDestroyTerrains || {};
  const killed = save.killedMonsters || {};
  const keyOf = (x, y) => `${save.mapId},${x},${y}`;

  // 地面底色：缩略图尺寸很小，地面纹理不参与预览，统一填深底色即可。
  ctx.fillStyle = "#161a22";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const drawBlock = (value, x, y) => {
    if (!value) {
      return;
    }
    const key = keyOf(x, y);
    if (destroyed[key] || killed[key]) {
      return;
    }
    const data = transform(value, loader);
    if (!data || data.image === null) {
      return;
    }
    const img = getImage(loader, data.image);
    if (!img) {
      return;
    }
    const g = sliceGeometry(img, data);
    ctx.drawImage(
      img,
      g.srcX, g.srcY, g.srcW, g.srcH,
      x * tilePx, y * tilePx, g.txW * tilePx, g.txH * tilePx
    );
  };

  (map.mapTerrains || []).forEach((row, y) => {
    row.forEach((value, x) => drawBlock(value, x, y));
  });
  (map.mapEvents || []).forEach((item) => {
    if (!eventVisible(item, previewState)) {
      return;
    }
    drawBlock(item.value, item.x, item.y);
  });

  // 主角：与 Hero 组件同一图集，静止当前朝向帧；先叠小人，再在最上层铺一枚
  // 半透明金色定位点，缩略图里即使小人偏小也能辨出落点。
  const pos = save.position || {};
  const heroImg = getImage(loader, "Characters/hero");
  if (heroImg) {
    const rs = heroImg.$rasterScale || 1;
    const sy = pos.sy || 0;
    ctx.drawImage(
      heroImg,
      0, sy * CELL * rs, CELL * rs, CELL * rs,
      pos.x * tilePx, pos.y * tilePx, tilePx, tilePx
    );
  }
  // 最上层铺一枚半透明金色定位点，缩略图里即使小人偏小也能辨出落点。
  ctx.fillStyle = "rgba(255, 209, 102, 0.55)";
  ctx.beginPath();
  ctx.arc((pos.x + 0.5) * tilePx, (pos.y + 0.5) * tilePx, tilePx * 0.26, 0, Math.PI * 2);
  ctx.fill();
  // 整图标记：供引擎 Draw 跳过图集切片，整张离屏图贴到缩略图框。
  canvas.$wholeImage = true;
  return canvas;
}

// 预览指纹：楼层 / 坐标 / 击杀与拆除数量变化才需要重算。
export function previewFingerprint(save) {
  if (!save) {
    return "";
  }
  const killed = Object.keys(save.killedMonsters || {}).length;
  const destroyed = Object.keys(save.mapsDestroyTerrains || {}).length;
  const pos = save.position || {};
  return `${save.mapId}|${pos.x},${pos.y}|${killed}|${destroyed}`;
}
