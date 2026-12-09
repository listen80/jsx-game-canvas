import Render from "./core/Render";
import Loader from "./core/Loader";
import Sound from "./core/Sound";
import EventStream from "./core/EventStream";

import EventEmitter from "./core/EventEmitter";

import { createNode, patchNode } from "./core/Node";
import { FONT_FAMILY } from "./const/fonts";

import { clone } from "./utils/object";
import { calcLength } from "./utils/string";
import { setStorage, getStorage } from "./utils/storage";
import { findPath } from "./utils/physics";
import Grid from "./components/Grid";
import Column from "./components/Column";

// 引擎对外统一出口：Game 侧只从 Engine 入口取，不直接戳内部模块深路径。
export { FONT_FAMILY, clone, calcLength, setStorage, getStorage, findPath, Grid, Column };

// 连续出错超过这个数就停帧：一帧的偶发异常可以跳过，但状态损坏时
// 继续 60fps 空转只会刷日志、掩盖故障。
const MAX_CONSECUTIVE_FRAME_ERRORS = 30;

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

    this.$sound = new Sound(config); // 音频控制器
    this.$loader.attachSound(this.$sound); // 首屏进度条纳入声音批量预加载
    this.$render = new Render(config, this.$loader); // 渲染器 + 事件控制器

    this.$eventStream = new EventStream(this);

    this.$event = new EventEmitter({
      $config: this.$config,
      $state: this.$state,
      $loader: this.$loader,
      $sound: this.$sound,
      $render: this.$render,
    });
    // 自引用：事件处理器常需要转发另一个事件（例如「开面板顺带关商店」）。
    // 构造 EventEmitter 时 this.$event 还不存在，只能建好后再补进 mixin。
    this.$event.mixin.$event = this.$event;

    this.$root = null;

    // 先把主字体加载就绪，再启动其余资源批次与首帧渲染：
    // 避免 Loading 页的标题/文案先用系统回退字体绘制，字形字重不一致。
    this.$loader.ensureFontLoaded(config).then(() => {
      this.$loader.init(config); // 资源加载器
      this.gameStart();
    });
  }

  gameStop() {
    this.$running = false;
    if (this.$requestAnimationId) {
      cancelAnimationFrame(this.$requestAnimationId);
      this.$requestAnimationId = null;
    }
    // 停帧时一并解绑输入，避免 restart 后同一次点击被两套监听重复处理。
    this.$eventStream?.destroy?.();
  }

  gameStart() {
    // 重复调用不应产生第二条 rAF 循环：否则 gameStop 只能取消最后一条，
    // 旧循环会继续在后台跑并反复重建整棵树。
    if (this.$running) {
      return;
    }
    this.$eventStream?.bindEvents?.();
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
          // 页面切到后台时不渲染：rAF 自身会降频，但整棵树每帧重建 + 重绘
          // 仍是纯浪费。游戏内计时都用绝对时间戳，跳过帧不会让剧情/限时走样，
          // 回到前台第一帧立刻补上。
          if (typeof document === "undefined" || !document.hidden) {
            this.gameKeyFrame();
          }
          // 正常帧清零；同一错误只在首次出现时打印，恢复后再次出错还能再报。
          this.$frameErrors = 0;
          this.$lastFrameError = null;
        } catch (error) {
          this.reportFrameError?.(error);
        } finally {
          next();
        }
      });
    };
    next();
  }

  // 帧异常节流上报：同一个错误反复出现时只打印一次；但连续出错达到阈值
  // 就停帧并给出可见提示，避免坏状态下 60fps 空转、玩家只看到卡死的画面。
  reportFrameError(error) {
    this.$frameErrors = (this.$frameErrors || 0) + 1;
    const message = (error && error.message) || String(error);
    if (message !== this.$lastFrameError) {
      this.$lastFrameError = message;
      console.error("[Engine] 帧更新异常，循环已跳过该帧", error);
    }
    if (this.$frameErrors >= MAX_CONSECUTIVE_FRAME_ERRORS) {
      this.gameStop();
      console.error(`[Engine] 连续 ${MAX_CONSECUTIVE_FRAME_ERRORS} 帧异常，已停止游戏循环`, error);
      this.showFatalError(message);
    }
  }

  showFatalError(message) {
    let box = document.getElementById("engine-fatal");
    if (!box) {
      box = document.createElement("div");
      box.id = "engine-fatal";
      Object.assign(box.style, {
        position: "fixed",
        left: "50%",
        top: "50%",
        transform: "translate(-50%, -50%)",
        zIndex: "99999",
        maxWidth: "80vw",
        padding: "16px 20px",
        background: "#1b1b1b",
        color: "#fff",
        border: "1px solid #f66",
        borderRadius: "8px",
        font: "14px/1.6 sans-serif",
        textAlign: "center",
      });
      const text = document.createElement("div");
      box.appendChild(text);
      const button = document.createElement("button");
      button.textContent = "刷新重试";
      button.style.marginTop = "12px";
      button.addEventListener("click", () => location.reload());
      box.appendChild(button);
      document.body.appendChild(box);
    }
    box.firstChild.textContent = `引擎已停止：连续 ${MAX_CONSECUTIVE_FRAME_ERRORS} 帧异常。${message || ""}`;
  }

  gameKeyFrame() {
    // 录像按帧号记录/回放，帧计数必须单调递增且不随停帧重置。
    this.$frame = (this.$frame || 0) + 1;
    this.$eventStream?.tick?.();
    this.$eventStream.calc(this.$root);
    const newRoot = createNode.call(this, this.$app, null);
    this.$root = patchNode(this.$root, newRoot);
    this.$render.render(this.$root); // 渲染开始
  }
}
