import { loadJSON, loadText, loadImage } from "../utils/http";


export default class Loader {
  #resource = Object.create(null);
  constructor() {
    this.loaded = 0;
    this.total = 0;
    this.loading = true;

    this.#resource = Object.create(null);
    this.#resource.maps = Object.create(null);
    this.#resource.shops = Object.create(null);
    this.#resource.image = Object.create(null);
    this.#resource.sprites = Object.create(null);
  }

  init(config) {
    this.config = config;
    this.loadMapping();
    this.loadImage();
    this.loadSprite();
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

  loadMapping() {
    this.config.resource.mapping.forEach((name) => {
      this.total++;
      loadText(`Data/${name}`).then((data) => {
        this.loaded++;
        this.#resource.mapping = data;
        this.checkStatus();
      });
    });
  }

  loadImage() {
    this.config.resource.images.forEach((name) => {
      this.total++;
      loadImage(`Image/${name}`).then((data) => {
        this.#resource.image[name] = data;
        this.loaded++;
        this.checkStatus();
      });
    });
  }

  loadSprite() {
    this.config.resource.sprites.forEach((name) => {
      this.total++;
      loadImage(`Sprite/${name}.png`).then((data) => {
        this.#resource.image[name] = data;
        this.loaded++;
        this.checkStatus();
      });
      this.total++;
      loadText(`Sprite/${name}.dat`).then((data) => {
        this.#resource.sprites[name] = data;
        this.loaded++;
        this.checkStatus();
      });
    });
  }

  loadMap(id) {
    this.loaded = 0;
    this.total = 0;
    // 换层也要走 Loading 场景：此前只有首次资源加载会把 loading 置 true，
    // 换层时画面停留在旧楼层（或标题闪现），进度条也不动。
    this.loading = true;
    this.total++;
    return loadJSON(`Maps/${id}.json`)
      .then((data) => {
        this.#resource.maps[id] = data;
        this.loaded++;
        this.checkStatus();
        return data;
      })
      .catch((error) => {
        this.loading = false;
        throw error;
      });
  }

  loadShop(id) {
    this.loaded = 0;
    this.total = 0;

    this.total++;
    return loadJSON(`Shops/${id}.json`).then((data) => {
      this.#resource.shops[id] = data;
      this.loaded++;
      this.checkStatus();
      return data;
    });
  }

  loadJSON(id) {
    this.loaded = 0;
    this.total = 0;

    this.total++;
    return loadJSON(`Data/${id}.json`).then((data) => {
      this.#resource.maps[id] = data;
      this.loaded++;
      this.checkStatus();
      return data;
    });
  }

  loadConfig() {
    return loadJSON("config.json");
  }
}
