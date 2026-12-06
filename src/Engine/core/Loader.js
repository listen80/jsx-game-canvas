import { loadJSON, loadText, loadImage } from "../utils/http";

// 缺图重试冷却：绘制时会对缺图每帧调用 loadImageByName，若失败后立刻放行
// 重试就会变成每帧一次 404。冷却期内直接 reject（调用方已有 catch），
// 超时后允许再试一次，服务器恢复后图片仍能自动补上。
const IMAGE_RETRY_MS = 3000;

// 单体 sprite 的图集几何：每个 sprite 文件是一条横向帧带（frames 帧 × cell 格），
// 合成画布按 dat 行序（sy）纵向堆叠，与原整图集布局逐像素一致。
const SPRITE_LAYOUT = {
  enemys: { cell: 32, frames: 2 },
  npcs: { cell: 32, frames: 2 },
  animates: { cell: 32, frames: 4 },
  items: { cell: 32, frames: 1 },
  icons: { cell: 32, frames: 1 },
  terrains: { cell: 32, frames: 1 },
  boss: { cell: 96, frames: 2 },
};

export default class Loader {
  #resource = Object.create(null);
  #pendingImages = Object.create(null);
  #failedImages = Object.create(null);
  // dat 表加载 promise：单体 SVG 合成路径要等它给出行序（sy）
  #spriteTables = Object.create(null);

  constructor() {
    this.loaded = 0;
    this.total = 0;
    this.loading = true;
    // 进度条代次：只在首屏资源 / 换层地图加载时递增，
    // 避免打开商店列表时把游戏闪切到 Loading 场景。
    this.generation = 0;
    // 资源代次：按资源键单独记录，保证并发加载多个商店都能落地，
    // 同时同一键的旧请求不会覆盖新请求。
    this.requestId = 0;
    this.latestRequest = Object.create(null);

    this.#resource.maps = Object.create(null);
    this.#resource.shops = Object.create(null);
    this.#resource.image = Object.create(null);
    this.#resource.sprites = Object.create(null);
    // mapping 也必须预初始化：加载失败时 transform 会读 getResource("mapping")[id]，
    // undefined 会让每帧渲染前抛错，画布永久空白。
    this.#resource.mapping = Object.create(null);
  }

  init(config) {
    this.config = config;
    const gen = this.beginLoad();
    this.loadMapping(gen);
    this.loadImage(gen);
    this.loadSprite(gen);
  }

  // 开一批带进度条资源的加载：重置进度并让在途的旧回调失效
  beginLoad() {
    this.generation++;
    this.loaded = 0;
    this.total = 0;
    this.loading = true;
    return this.generation;
  }

  isCurrent(gen) {
    return gen === this.generation;
  }

  startRequest(kind, id) {
    const key = `${kind}:${id}`;
    const token = ++this.requestId;
    this.latestRequest[key] = token;
    return { key, token };
  }

  isLatest({ key, token }) {
    return this.latestRequest[key] === token;
  }

  getLoading() {
    return this.loading;
  }

  getResource(name) {
    return this.#resource[name];
  }

  checkStatus() {
    if (this.loaded >= this.total) {
      this.loading = false;
    }
  }

  // 失败也要推进 loaded，否则 loaded 永远追不上 total。
  // 原实现直接置 loading=false 却不加 loaded：进度条状态与 UI 场景不一致，
  // 后续成功回调再 checkStatus 时可能被误判。与图片失败的兜底保持一致。
  fail(gen, label, error) {
    if (gen !== undefined && this.isCurrent(gen)) {
      this.loaded++;
      this.checkStatus();
    }
    console.error(`[Loader] ${label} 加载失败`, error);
  }

  // 单张图片按需加载并去重；绘制时缺图兜底也走这里，
  // 不能调用无参的 loadImage()（那会重新加载配置里的所有图片）。
  loadImageByName(name, gen, base = "Image", key = name) {
    // pending / 资源 / 失败记录全部按 base+key 区分：Image/foo 与 Sprite/foo
    // 是两张不同的图，共用裸 key 会互相顶替。
    const cacheKey = `${base}/${key}`;
    const cached = this.#resource.image[cacheKey];
    if (cached) {
      return Promise.resolve(cached);
    }
    const failedAt = this.#failedImages[cacheKey];
    if (failedAt && Date.now() - failedAt < IMAGE_RETRY_MS) {
      return Promise.reject(new Error(`图片 ${base}/${name} 加载失败，冷却中`));
    }
    if (!this.#pendingImages[cacheKey]) {
      this.#pendingImages[cacheKey] = loadImage(`${base}/${name}`)
        .then((img) => {
          this.#resource.image[cacheKey] = img;
          delete this.#pendingImages[cacheKey];
          delete this.#failedImages[cacheKey];
          return img;
        })
        .catch((error) => {
          delete this.#pendingImages[cacheKey];
          this.#failedImages[cacheKey] = Date.now();
          if (gen === undefined || this.isCurrent(gen)) {
            console.error(`[Loader] 图片 ${base}/${name} 加载失败`, error);
          }
          throw error;
        });
    }
    return this.#pendingImages[cacheKey];
  }

  loadMapping(gen) {
    this.config.resource.mapping.forEach((name) => {
      this.total++;
      loadText(`Data/${name}`)
        .then((data) => {
          if (!this.isCurrent(gen)) {
            return;
          }
          this.#resource.mapping = data;
          this.loaded++;
          this.checkStatus();
        })
        .catch((error) => this.fail(gen, `Data/${name}`, error));
    });
  }

  loadImage(gen) {
    // 矢量图片覆盖：vectorImages 列出不带扩展名的资源键（如 "Characters/hero"）。
    // 命中后直接 loadImage 加载 Image/<name>.svg（不走 loadImageByName 缓存，
    // 避免与回退 PNG 共用同一 cacheKey：SVG 失败会把 PNG 的重试一并冷却），
    // 栅格化后写回原 <name>.png 资源键——消费方（Hero/Talk/Battle 的
    // image="Characters/hero.png"）与 Draw 抽帧逻辑都无需改动。
    const vectorImages = this.config.resource.vectorImages || [];
    const rasterScale = this.config.resource.vectorRasterScale || 2;
    this.config.resource.images.forEach((name) => {
      this.total++;
      const isVector = vectorImages.includes(name.replace(/\.(png|jpe?g)$/i, ""));
      if (isVector) {
        loadImage(`Image/${name.replace(/\.(png|jpe?g)$/i, ".svg")}`)
          .then((img) => {
            if (rasterScale > 1) {
              try {
                const canvas = document.createElement("canvas");
                const sw = img.naturalWidth || img.width;
                const sh = img.naturalHeight || img.height;
                canvas.width = Math.max(1, Math.round(sw * rasterScale));
                canvas.height = Math.max(1, Math.round(sh * rasterScale));
                canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
                // 标记倍率供 Draw.drawImage 换算抽帧源坐标；目标尺寸不变。
                canvas.$rasterScale = rasterScale;
                this.#resource.image[`Image/${name}`] = canvas;
              } catch (error) {
                // 栅格化失败继续用原始 SVG（慢但能显示），不让整批加载卡死。
                console.warn(`[Loader] 矢量图片 ${name} 预栅格化失败，使用原始 SVG`, error);
                this.#resource.image[`Image/${name}`] = img;
              }
            } else {
              this.#resource.image[`Image/${name}`] = img;
            }
            if (!this.isCurrent(gen)) {
              return;
            }
            this.loaded++;
            this.checkStatus();
          })
          .catch((error) => {
            console.warn(`[Loader] 矢量图片 ${name} 加载失败，回退 PNG`, error);
            this.loadImageByName(name, gen, "Image", name)
              .then(() => {
                if (!this.isCurrent(gen)) {
                  return;
                }
                this.loaded++;
                this.checkStatus();
              })
              .catch(() => {
                if (this.isCurrent(gen)) {
                  this.loaded++;
                  this.checkStatus();
                }
              });
          });
        return;
      }
      this.loadImageByName(name, gen)
        .then(() => {
          if (!this.isCurrent(gen)) {
            return;
          }
          this.loaded++;
          this.checkStatus();
        })
        .catch(() => {
          // 图片失败不能吞掉：否则 loaded 永远追不上 total，loading 卡死在加载页。
          // loadImageByName 内部已打印具体错误，这里只推进进度让首屏能继续。
          if (this.isCurrent(gen)) {
            this.loaded++;
            this.checkStatus();
          }
        });
    });
  }

  // 单体 SVG 加载路径：Sprite/<type>/<id>.svg（每个 sprite 一个文件），
  // 全部就绪后按 SPRITE_LAYOUT 合成一张 2x 离屏图集 canvas。
  // 任何一个单体缺失/失败都会 reject，由调用方回退到整图集 SVG（再回退 PNG）。
  async loadIndividualAtlas(name, gen, rasterScale) {
    const layout = SPRITE_LAYOUT[name];
    if (!layout || !this.#spriteTables[name]) {
      throw new Error(`no layout or dat table for ${name}`);
    }
    const table = await this.#spriteTables[name];
    const rows = Object.keys(table)
      .map((id) => ({ id, sy: table[id].sy || 0 }))
      .sort((a, b) => a.sy - b.sy);
    const { cell, frames } = layout;
    const images = await Promise.all(
      rows.map((row) =>
        this.loadImageByName(`${name}/${row.id}.svg`, gen, "Sprite", `${name}/${row.id}`)
      )
    );
    // 关键：SVG 必须在加载时一次性栅格化到离屏 canvas，不能每帧直接 drawImage SVG。
    // 浏览器每次对 SVG 做 9 参数抽帧都会重新栅格化整张矢量图（animates 1887 条
    // path、icons 1736 条），实测把地图帧耗时从 1.4ms 拖到 17ms（约 20fps）。
    // 预栅格化到 2x 后每帧只是位图抽帧，帧率回到 PNG 水平，且矢量放大 2x 后
    // 画到缩放的物理画布上仍是高清。rasterScale 可在 config 调整，<=1 关闭。
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(frames * cell * rasterScale));
    canvas.height = Math.max(1, Math.round(rows.length * cell * rasterScale));
    const ctx = canvas.getContext("2d");
    images.forEach((img, i) => {
      ctx.drawImage(
        img,
        0, Math.round(rows[i].sy * cell * rasterScale),
        canvas.width, Math.round(cell * rasterScale)
      );
    });
    // 标记倍率供 Draw.drawImage 换算抽帧源坐标；$composed 供调用方跳过重复栅格化。
    canvas.$rasterScale = rasterScale;
    canvas.$composed = true;
    this.#resource.image[`Sprite/${name}`] = canvas;
    return canvas;
  }

  loadSprite(gen) {
    // 矢量 sprite：config.resource.vectorSprites 列出的类型优先加载单体 SVG
    //（Sprite/<type>/<id>.svg），全部成功后合成图集画布；
    // 失败回退整图集 Sprite/<type>.svg，再失败回退 PNG。
    const vectorSprites = this.config.resource.vectorSprites || [];
    const rasterScale = this.config.resource.vectorRasterScale || 2;
    this.config.resource.sprites.forEach((name) => {
      // dat 表先行加载并存 promise：单体路径需要它的行序（sy）来合成图集。
      this.total++;
      this.#spriteTables[name] = loadText(`Sprite/${name}.dat`)
        .then((data) => {
          // 不做 isCurrent 门控：换层 beginLoad 会递增 generation，
          // 但 dat 表是全局资源，必须无条件落地，否则首屏点击「开始」快时
          // 单体合成拿不到表（曾因此整体回退整图集）。
          this.#resource.sprites[name] = data;
          this.loaded++;
          this.checkStatus();
          return data;
        })
        .catch((error) => {
          this.fail(gen, `Sprite/${name}.dat`, error);
          throw error;
        });

      this.total++;
      const progress = () => {
        if (this.isCurrent(gen)) {
          this.loaded++;
          this.checkStatus();
        }
      };
      const useVector = vectorSprites.includes(name);
      let imagePromise;
      if (useVector) {
        // 图集在 Sprite/ 目录，资源键仍用 type（如 enemys）供 EventBlock 取图
        imagePromise = this.loadIndividualAtlas(name, gen, rasterScale)
          .catch((error) => {
            console.warn(`[Loader] ${name} 单体 SVG 加载失败，回退整图集`, error);
            return this.loadImageByName(`${name}.svg`, gen, "Sprite", name);
          })
          .then((img) => {
            // 资源写入同样不做 isCurrent 门控（理由同上）：回退整图集的
            // 栅格化结果必须无条件落地，否则换层竞态下丢资源。
            // 单体合成路径已直接写入资源（$composed），这里只处理整图集回退：
            // PNG 回退路径不栅格化，保持原样；只有真正加载成功的 SVG 才处理。
            if (img && img.$composed) {
              progress();
              return;
            }
            if (
              rasterScale > 1 &&
              img &&
              typeof img.src === "string" &&
              /\.svg(\?|$)/i.test(img.src)
            ) {
              try {
                const canvas = document.createElement("canvas");
                const sw = img.naturalWidth || img.width;
                const sh = img.naturalHeight || img.height;
                canvas.width = Math.max(1, Math.round(sw * rasterScale));
                canvas.height = Math.max(1, Math.round(sh * rasterScale));
                const ctx = canvas.getContext("2d");
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                // 标记倍率供 Draw.drawImage 换算抽帧源坐标；目标尺寸不变。
                canvas.$rasterScale = rasterScale;
                this.#resource.image[`Sprite/${name}`] = canvas;
              } catch (error) {
                // 栅格化失败则继续用原始 SVG（慢但能显示），不让整批加载卡死。
                console.warn(`[Loader] 图集 ${name} 预栅格化失败，使用原始 SVG`, error);
              }
            }
            progress();
          })
          .catch(progress);
      } else {
        imagePromise = this.loadImageByName(`${name}.png`, gen, "Sprite", name)
          .then(progress)
          .catch(progress);
      }
      // 占位引用避免 unused 告警；实际进度回调已在内部处理
      void imagePromise;
    });
  }

  loadMap(id) {
    const gen = this.beginLoad();
    const request = this.startRequest("maps", id);
    this.total++;
    return loadJSON(`Maps/${id}.json`)
      .then((data) => {
        if (this.isLatest(request)) {
          this.#resource.maps[id] = data;
        }
        if (this.isCurrent(gen)) {
          this.loaded++;
          this.checkStatus();
        }
        return data;
      })
      .catch((error) => {
        this.fail(gen, `Maps/${id}.json`, error);
        throw error;
      });
  }

  // 无进度条的按需 JSON 请求统一走这里：按 kind 做代次控制、
  // 只在仍是最新请求时写入对应资源桶。
  // kind 同时决定 token 命名空间与资源桶，避免不同用途用同一 id 时互相顶掉
  // （原 loadJSON 用 "maps" 命名空间写 maps 桶，会和 loadMapMeta 的楼层名请求碰撞）。
  fetchInto(kind, id, url) {
    const request = this.startRequest(kind, id);
    return loadJSON(url)
      .then((data) => {
        if (this.isLatest(request)) {
          const bucket = this.#resource[kind] || (this.#resource[kind] = Object.create(null));
          bucket[id] = data;
        }
        return data;
      })
      .catch((error) => {
        this.fail(undefined, url, error);
        throw error;
      });
  }

  // 商店不存在 Loading 场景，不重置进度也不置 loading，
  // 只做按 key 的请求代次控制。
  loadShop(id) {
    return this.fetchInto("shops", id, `Shops/${id}.json`);
  }

  // 只取地图元信息（如中文楼层名），不触发进度条/Loading 场景。
  // 楼层列表需要显示 27 层的名字，走 loadMap 会闪 Loading 并切地图。
  loadMapMeta(id) {
    return this.fetchInto("maps", id, `Maps/${id}.json`);
  }

  // Data 目录的配置 JSON（如 propertyNames）。用独立 "data" 桶，
  // 与地图请求彻底隔离。
  loadJSON(id) {
    return this.fetchInto("data", id, `Data/${id}.json`);
  }

  loadConfig() {
    return loadJSON("config.json");
  }
}
