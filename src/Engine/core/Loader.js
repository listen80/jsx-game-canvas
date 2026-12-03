import { loadJSON, loadText, loadImage } from "../utils/http";

export default class Loader {
  #resource = Object.create(null);
  #pendingImages = Object.create(null);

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
    if (this.loaded === this.total) {
      this.loading = false;
    }
  }

  fail(gen, label, error) {
    if (gen !== undefined && this.isCurrent(gen)) {
      this.loading = false;
    }
    console.error(`[Loader] ${label} 加载失败`, error);
  }

  // 单张图片按需加载并去重；绘制时缺图兜底也走这里，
  // 不能调用无参的 loadImage()（那会重新加载配置里的所有图片）。
  loadImageByName(name, gen, base = "Image", key = name) {
    const cacheKey = `${base}/${key}`;
    if (this.#resource.image[key]) {
      return Promise.resolve(this.#resource.image[key]);
    }
    if (!this.#pendingImages[cacheKey]) {
      this.#pendingImages[cacheKey] = loadImage(`${base}/${name}`)
        .then((img) => {
          this.#resource.image[key] = img;
          delete this.#pendingImages[cacheKey];
          return img;
        })
        .catch((error) => {
          delete this.#pendingImages[cacheKey];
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
    this.config.resource.sprites.forEach((name) => {
      this.total++;
      // 图集 PNG 在 Sprite/ 目录，资源键仍用 type（如 enemys）供 EventBlock 取图
      this.loadImageByName(`${name}.png`, gen, "Sprite", name)
        .then(() => {
          if (!this.isCurrent(gen)) {
            return;
          }
          this.loaded++;
          this.checkStatus();
        })
        .catch(() => {
          // 同 loadImage：图集 PNG 失败也要推进进度，避免永久卡在 Loading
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

  // 商店不存在 Loading 场景，不重置进度也不置 loading，
  // 只做按 key 的请求代次控制。
  loadShop(id) {
    const request = this.startRequest("shops", id);
    return loadJSON(`Shops/${id}.json`)
      .then((data) => {
        if (this.isLatest(request)) {
          this.#resource.shops[id] = data;
        }
        return data;
      })
      .catch((error) => {
        this.fail(undefined, `Shops/${id}.json`, error);
        throw error;
      });
  }

  // 只取地图元信息（如中文楼层名），不触发进度条/Loading 场景。
  // 楼层列表需要显示 27 层的名字，走 loadMap 会闪 Loading 并切地图。
  loadMapMeta(id) {
    const request = this.startRequest("maps", id);
    return loadJSON(`Maps/${id}.json`)
      .then((data) => {
        if (this.isLatest(request)) {
          this.#resource.maps[id] = data;
        }
        return data;
      })
      .catch((error) => {
        this.fail(undefined, `Maps/${id}.json`, error);
        throw error;
      });
  }

  loadJSON(id) {
    const request = this.startRequest("maps", id);
    return loadJSON(`Data/${id}.json`)
      .then((data) => {
        if (this.isLatest(request)) {
          this.#resource.maps[id] = data;
        }
        return data;
      })
      .catch((error) => {
        this.fail(undefined, `Data/${id}.json`, error);
        throw error;
      });
  }

  loadConfig() {
    return loadJSON("config.json");
  }
}
