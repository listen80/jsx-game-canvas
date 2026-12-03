import Render from "./core/Render";
import Loader from "./core/Loader";
import Sound from "./core/Sound";
import EventStream from "./core/EventStream";

import EventEmitter from "./core/EventEmitter";

import { createNode, patchNode } from "./core/Node";

export default class Engine {
  constructor($app) {
    this.$app = $app;
    if (this.checkRunTime()) {
      this.$loader = new Loader();
      this.$loader
        .loadConfig()
        .catch((error) => {
          alert("config.json不存在" + error);
          return null;
        })
        .then((config) => config && this.init(config));
    } else {
      alert("不能直接运行index.html 或者 Chrome版本太老");
    }
  }

  checkRunTime() {
    // 只拒绝 file: 协议（fetch 静态资源会失败），其余按实际能力判断。
    // 旧实现依赖 navigator.userAgentData，导致 Firefox / Safari 被误判为老浏览器。
    if (location.protocol === "file:") {
      return false;
    }
    return (
      typeof fetch === "function" &&
      typeof Promise === "function" &&
      typeof requestAnimationFrame === "function" &&
      !!document.createElement("canvas").getContext("2d")
    );
  }

  init(config) {
    document.title = config.title;

    this.$config = config; // 游戏配置，不允许更改

    this.$state = { save: Object.create(null) }; // 游戏存档，可以修改

    this.$loader.init(config); // 资源加载器

    this.$sound = new Sound(config); // 音频控制器

    this.$render = new Render(config, this.$loader); // 渲染器 + 事件控制器

    this.$eventStream = new EventStream(this);

    this.$event = new EventEmitter({
      $config: this.$config,
      $state: this.$state,
      $loader: this.$loader,
      $sound: this.$sound,
      $render: this.$render,
    });

    this.$root = null;
    this.gameStart();
  }

  gameStop() {
    this.$running = false;
    if (this.$requestAnimationId) {
      cancelAnimationFrame(this.$requestAnimationId);
      this.$requestAnimationId = null;
    }
  }

  gameStart() {
    // 重复调用不应产生第二条 rAF 循环：否则 gameStop 只能取消最后一条，
    // 旧循环会继续在后台跑并反复重建整棵树。
    if (this.$running) {
      return;
    }
    this.$running = true;
    const next = () => {
      if (!this.$running) {
        return;
      }
      this.$requestAnimationId = requestAnimationFrame(() => {
        if (!this.$running) {
          return;
        }
        // 一帧里任何环节抛错（事件处理器 / 组件 render / 绘制）都不能让
        // rAF 循环断掉：next() 不执行则游戏永久停帧，而 $running 仍为 true
        // 又让 gameStart() 的重入保护拒绝重启，只能刷新页面。
        try {
          this.gameKeyFrame();
        } catch (error) {
          this.reportFrameError?.(error);
        } finally {
          next();
        }
      });
    };
    next();
  }

  // 帧异常节流上报：同一个错误反复出现时只打印一次，既不刷屏也不会
  // 让整条 rAF 循环静默死掉；开发环境可在控制台看到首个完整堆栈。
  reportFrameError(error) {
    const message = (error && error.message) || String(error);
    if (message !== this.$lastFrameError) {
      this.$lastFrameError = message;
      console.error("[Engine] 帧更新异常，循环已跳过该帧", error);
    }
  }

  gameKeyFrame() {
    this.$eventStream.calc(this.$root);
    const newRoot = createNode.call(this, this.$app, null);
    this.$root = patchNode(this.$root, newRoot);
    this.$render.render(this.$root); // 渲染开始
  }
}
