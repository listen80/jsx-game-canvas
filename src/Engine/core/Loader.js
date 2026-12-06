import { loadJSON, loadText, loadImage } from "../utils/http";

// 缺图重试冷却：绘制时会对缺图每帧调用 loadImageByName，若失败后立刻放行
// 重试就会变成每帧一次 404。冷却期内直接 reject（调用方已有 catch），
// 超时后允许再试一次，服务器恢复后图片仍能自动补上。
const IMAGE_RETRY_MS = 3000;

export default class Loader {
  #resource = Object.create(null);
  #pendingImages = Object.create(null);
  #failedImages = Object.create(null);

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
    this.config.resource.images.forEach((name) => {
      this.total++;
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

  loadSprite(gen) {
    // 矢量图集：config.resource.vectorSprites 列出的图集优先加载 .svg。
    // 关键：SVG 必须在加载时一次性栅格化到离屏 canvas，不能每帧直接 drawImage SVG。
    // 浏览器每次对 SVG 做 9 参数抽帧都会重新栅格化整张矢量图（animates 1887 条
    // path、icons 1736 条），实测把地图帧耗时从 1.4ms 拖到 17ms（约 20fps）。
    // 预栅格化到 2x 后每帧只是位图抽帧，帧率回到 PNG 水平，且矢量放大 2x 后
    // 画到缩放的物理画布上仍是高清。rasterScale 可在 config 调整，<=1 关闭。
    const vectorSprites = this.config.resource.vectorSprites || [];
    const rasterScale = this.config.resource.vectorRasterScale || 2;
    this.config.resource.sprites.forEach((name) => {
      this.total++;
      const useVector = vectorSprites.includes(name);
      const tryVector = useVector
        ? () => this.loadImageByName(`${name}.svg`, gen, "Sprite", name)
        : () => Promise.reject(new Error("not a vector sprite"));
      // 图集在 Sprite/ 目录，资源键仍用 type（如 enemys）供 EventBlock 取图
      tryVector()
        .catch((error) => {
          if (!useVector) {
            return this.loadImageByName(`${name}.png`, gen, "Sprite", name);
          }
          console.warn(`[Loader] 矢量图集 ${name}.svg 加载失败，回退 PNG`, error);
          return this.loadImageByName(`${name}.png`, gen, "Sprite", name);
        })
        .then((img) => {
          if (!this.isCurrent(gen)) {
            return;
          }
          // PNG 回退路径不栅格化，保持原样；只有真正加载成功的 SVG 才处理。
          if (
            useVector &&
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
          this.loaded++;
          this.checkStatus();
        })
        .catch(() => {
          // 同 loadImage：图集图片失败也要推进进度，避免永久卡在 Loading
          if (this.isCurrent(gen)) {
            this.loaded++;
            this.checkStatus();
          }
        });

      this.total++;
      loadText(`Sprite/${name}.dat`)
        .then((data) => {
          if (!this.isCurrent(gen)) {
            return;
          }
          this.#resource.sprites[name] = data;
          this.loaded++;
          this.checkStatus();
        })
        .catch((error) => this.fail(gen, `Sprite/${name}.dat`, error));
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
