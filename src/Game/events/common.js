import * as save from "@/utils/save";

import { clone } from "Engine";
import { settingsDefaults } from "@/utils/dev";
import { getBlockKey, markDestroyed, playDefeatAnimOnBlock } from "@/utils/block";
import { getFloorName } from "@/utils/floorName";
import { isBattleFailed, isInvincible, markBattleKilled, predictBattle, settleBattle } from "@/utils/battle";
import { anyModalOpen, closeAllModals, toggleModal } from "@/utils/modals";
import { entryStair, stairBackTo } from "@/utils/stairs";
import { pickEnterEvents, runEnterEvents } from "@/utils/enterEvents";
import { ruleText } from "@/utils/rules";

const getMapId = (data) =>
  typeof data === "string" ? data : data && (data.mapId || data.map);

// 旧版配置里 shops 预置了全部六间店（等于没有解锁门槛）。读旧档时用它判断
// 「这份 shops 只是当年的默认值」而不是玩家真的逛过这些店。
const LEGACY_DEFAULT_SHOPS = [
  "moneyShop1",
  "moneyShop2",
  "expShop1",
  "expShop2",
  "keyShop1",
  "keyShop2",
];

// 存档里的声音开关在开局/读档后同步到 Audio 控制器。
// 静音模式：URL 带 ?mute=1（或 all）时强制全静音，供自动化测试/E2E 使用，
// 优先于存档偏好；?mute=bgm / ?mute=se 只关对应一类。
const applySoundSettings = ($sound, settings) => {
  if (!$sound || !settings) {
    return;
  }
  let urlMute = null;
  try {
    urlMute = new URLSearchParams(window.location.search).get("mute");
  } catch (error) {
    urlMute = null;
  }
  if (urlMute === "1" || urlMute === "all") {
    $sound.setEnabled("bgm", false);
    $sound.setEnabled("se", false);
    return;
  }
  $sound.setEnabled("bgm", settings.bgm !== false && urlMute !== "bgm");
  $sound.setEnabled("se", settings.se !== false && urlMute !== "se");
};

// 打开存档弹窗之前同步抓一张当前游戏画面的缩略图。
// 若等弹窗渲染后再抓，截到的会是覆盖着半透明遮罩的画面。
const captureShot = ($render, $config) => {
  try {
    if (!$render || !$render.canvas) {
      return null;
    }
    const ratio = ($config && $config.screen && $config.screen.pixelRatio) || 32;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(16 * ratio);
    canvas.height = Math.round(9 * ratio);
    const source = $render.canvas;
    // 整屏是 2.3:1 的宽画布，直接压进 16:9 会纵向拉伸。
    // 这里按 16:9 从中间裁一块（略偏左，把左侧状态栏排除掉一点），保持真实比例。
    const cropW = Math.min(source.width, Math.round((source.height * 16) / 9));
    const cropX = Math.max(0, Math.min(source.width - cropW, Math.round(source.width * 0.47 - cropW / 2)));
    canvas
      .getContext("2d")
      .drawImage(source, cropX, 0, cropW, source.height, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.7);
  } catch (error) {
    return null;
  }
};

// 读档共用：用模板补齐旧存档缺失字段，并把声音开关同步到音频控制器。
// settings 是全局偏好、不随存档走，因此从独立键恢复而非用存档里的旧值覆盖。
const applyStoredSave = ($state, $config, $sound, stored) => {
  const template = clone($config.save);
  const data = stored || {};
  $state.save = Object.assign({}, template, data);
  // 浅合并会用存档里残缺的嵌套对象整体替换模板。例如旧档 hero 只有 {hp:500}
  // 时，atk/def 丢失，战斗算出 NaN 永不结束。逐字段补齐这几个核心对象。
  ["hero", "position", "items"].forEach((key) => {
    $state.save[key] = Object.assign({}, template[key] || {}, data[key] || {});
  });
  // 数组字段：坏档/旧档可能是 null 或非数组，直接用会让 Shop.ensureShop 的
  // includes/push、ShopList 的 map、Floor 的 visited 检查每帧抛错、商店白屏。
  ["shops", "floors"].forEach((key) => {
    if (!Array.isArray($state.save[key])) {
      $state.save[key] = clone(template[key] || []);
    }
  });
  // 商店改成「进过的店才进列表」：旧档里的 shops 是配置模板的全量清单，
  // 原样沿用等于开局就能进任何一间店，解锁条件形同虚设。恰好等于旧默认
  // 全量时视为默认值清空，之后由 Shop.ensureShop 在真正打开某间店时补记。
  if (LEGACY_DEFAULT_SHOPS.every((id) => $state.save.shops.includes(id))) {
    $state.save.shops = [];
  }
  $state.save.settings = save.loadSettings(settingsDefaults($config.save.settings), $state.save.settings);
  $state.save.stats = Object.assign({}, $config.save.stats, $state.save.stats);
  if (!Array.isArray($state.save.stats.visited)) {
    $state.save.stats.visited = [];
  }
  if (!$state.save.stats.startedAt) {
    $state.save.stats.startedAt = Date.now();
  }
  applySoundSettings($sound, $state.save.settings);
};

export const startGame = "startGame";
export const endGame = "endGame";
export const loadGame = "loadGame";
export const saveGame = "saveGame";
export const gotoMap = "gotoMap";
export const gotoTitle = "gotoTitle";
export const openShop = "openShop";
export const closeShop = "closeShop";
export const saveToSlot = "saveToSlot";
export const loadFromSlot = "loadFromSlot";
export const clearSaveSlot = "clearSaveSlot";
export const toggleSaveSlots = "toggleSaveSlots";
export const toggleLoadSlots = "toggleLoadSlots";

const loadMap = "loadMap";
const loadMaps = "loadmaps";
const setSave = "setSave";
const checkSave = "checkSave";
const setSaveByStr = "setSaveByStr";
const checkSaveByStr = "checkSaveByStr";
const removeBlock = "removeBlock";
const removeMapBlock = "removeMapBlock";
const requireFlag = "requireFlag";
const restoreSnapshot = "restoreSnapshot";
// 自动存档点：战斗开始/开门/换层等"有代价的不可逆操作"前快照到第 6 存档位。
// 读档触发的 gotoMap 会重拍，用 skipAutoOnce 跳过这次重拍，保住快照本身
// （例如战败换层时不让战败后的状态覆盖掉开打前的自动存档）。
const snapshotAuto = ($state, $render, $config) => {
  if ($state.skipAutoOnce) {
    $state.skipAutoOnce = false;
    return;
  }
  // 顺手抓当前画面做缩略图：读档弹窗里自动存档也能看到「当时在哪儿」，
  // 不再是灰底「自动记录 · 无截图」。抓不到（无渲染器）就退化成无图。
  save.saveAuto($state.save, captureShot($render, $config));
};

const battle = "battle";
const enemy = "enemy";
const closeBattle = "closeBattle";

const enemyName = (enemy) =>
  (enemy && (enemy.cnName || enemy.name)) || ruleText("enemyFallback");

// 有专属叫声资源的怪物（public/Sound/enemy/，文件名 = mapping.dat 的怪物 id）。
// 其余怪物没有录音，不存在对应文件就不播，避免无谓的 404 下载。
const ENEMY_CRIES = ["blackMagician", "brownWizard", "redWizard", "whiteKing"];

// 战斗入口共用流程：战败怪物拦截 → 打不过则提示并拒绝进入 → 快速战斗直接结算。
// 返回 false 时 EventBlock 会让主角停在原地，事件链不再往下走。
const startBattle = (emit, enemy, { $state, $sound, $render, $config }, next) => {
  const blockKey = $state.battleBlockKey;
  if (isBattleFailed($state, blockKey)) {
    // 失败/受阻统一音效：与全局失败提示共用 sell.mp3
    $sound && $sound.play("se", "sell.mp3");
    emit("message", ruleText("battleLost", { enemy: enemyName(enemy) }));
    return false;
  }

  const predict = predictBattle($state.save.hero, enemy);
  // 无敌模式为一击必杀：无视血量与破防，一律放行直接秒杀。
  const invincible = isInvincible($state);
  const canWin = predict.canWin || invincible;
  if (!canWin) {
    $sound && $sound.play("se", "sell.mp3");
    const reason = predict.heroHit <= 0
      ? ruleText("battleNoBreak")
      : ruleText("battleCantWin", { damage: predict.damage, hp: $state.save.hero.hp });
    emit("message", ruleText("battleBlocked", { enemy: enemyName(enemy), reason }));
    return false;
  }

  // 能开打才播怪物叫声（enemy/<怪物名>.mp3）与挥击音；被拦截的"战斗"不响。
  // 怪物的 name 是中文显示名（如"白衣武士"），英文 id 在 id 字段（如 whiteKing）。
  const cryId = enemy && (enemy.id || enemy.name);
  if ($sound && cryId && ENEMY_CRIES.indexOf(cryId) >= 0) {
    $sound.play("enemy", `${cryId}.mp3`);
  }

  // 战斗开始前留自动存档：打输了/误触怪物，第 4 位可以取回开打前的状态
  snapshotAuto($state, $render, $config);

  if ($state.save.settings && $state.save.settings.quickBattle) {
    // 快速战斗不弹面板，结算后直接续接后续事件（如 removeBlock 清掉怪物格）。
    const result = settleBattle($state, enemy, blockKey);
    $sound && $sound.play("se", "attack.mp3");
    if (result.win) {
      // 记击杀：普通怪靠 removeBlock 把自身格摘掉，但守门怪的事件链只移除别的格
      // （开门），自身格仍在地图上。洞察图鉴据此判定「已死亡」。
      markBattleKilled($state, blockKey, enemyName(enemy));
      // 击倒粒子由怪物图块自身在倒地格喷发（playDefeatAnim），快速/正常战斗同一套。
      // 守门怪（冥队长/红王/白王…）的 DSL 事件链只清理门与铁框，不移除自身；
      // 这里统一在胜利后摘掉怪物所在格。普通怪的链里本就有 removeBlock(自身)，
      // markDestroyed 幂等，重复执行无害。快速战斗不弹窗，结算完即播击倒动画。
      if (blockKey && !playDefeatAnimOnBlock($state, blockKey)) {
        emit("removeBlock", blockKey);
      }
    }
    $state.battleBlockKey = null;
    $state.battleCallback = null;
    $state.enemy = null;
    emit("message", ruleText("quickBattle", {
      enemy: enemyName(enemy),
      money: result.money,
      exp: result.exp,
    }));
    next && next();
    return true;
  }

  $state.enemy = enemy;
  $state.battleCallback = next;
  $state.showBattle = true;
  return true;
};

export default {
  [startGame](data, { $state, $config, $sound }) {
    // 清理旧版「回退」功能的独立存储键（已改为第 6 存档位自动存档）
    try {
      localStorage.removeItem("gameUndo");
    } catch (e) {
      /* 隐私模式等 localStorage 不可用时忽略 */
    }
    $state.save = clone($config.save);
    // 设置随存档走：新档取默认模板，旧独立键偏好做一次性回填迁移。
    $state.save.settings = save.loadSettings(settingsDefaults($config.save.settings));
    $state.save.stats.startedAt = Date.now();
    applySoundSettings($sound, $state.save.settings);
    this.emit("gotoMap", $state.save.mapId);
  },

  [endGame]() {
    // 原实现 window.close() 在浏览器里无效（脚本无法关闭非脚本打开的窗口），
    // 且全项目无调用。保留出口但改为回标题，DSL 若误用也能安全收场。
    this.emit("gotoTitle");
  },

  [loadGame](data, { $state, $config, $sound }) {
    // 「继续」优先读最近存档镜像；镜像缺失时回退到最近写入的槽位，
    // 保证标题页判定「有存档」后点继续一定能载入。
    const slot = save.latestSlot();
    const stored = save.loadGame() || (slot && slot.save);
    if (!stored) {
      $sound && $sound.play("se", "sell.mp3");
      this.emit("message", ruleText("saveMissing"));
      return;
    }
    applyStoredSave($state, $config, $sound, stored);
    this.emit("gotoMap", $state.save.mapId);
    // 读档音效放在 gotoMap 之后：gotoMap 一进来会 stopAll，先播会被清掉
    $sound && $sound.play("se", "load.mp3");
    const floorName = getFloorName($state.save.mapId, $state.map);
    this.emit("message", ruleText("backToFloor", { floor: floorName }));
  },

  [saveGame](data, { $state, $sound }) {
    save.saveGame($state.save);
    // 存读档一族统一用 load.mp3（读档成功同款）
    $sound && $sound.play("se", "load.mp3");
    this.emit("message", ruleText("saveOk"));
  },

  // 存档/读档弹窗：开存档前先截当前画面，避免截到弹窗遮罩。
  [toggleSaveSlots](data, { $state, $event, $render, $config }) {
    const opening = toggleModal($state, $event, "showSaveSlots");
    if (opening) {
      $state.saveShot = captureShot($render, $config);
    }
  },

  [toggleLoadSlots](data, { $state, $event }) {
    toggleModal($state, $event, "showLoadSlots");
  },

  [saveToSlot](index, { $state, $sound }) {
    if (!Number.isInteger(index) || index < 0 || index >= save.SLOT_COUNT) {
      return;
    }
    // 第 4 位是自动存档（战斗/开门/换层前自动快照），不允许手动覆盖
    if (index === save.AUTO_SLOT_INDEX) {
      $sound && $sound.play("se", "sell.mp3");
      this.emit("message", ruleText("saveAutoSlot", { index: save.AUTO_SLOT_INDEX + 1 }));
      return;
    }
    try {
      save.saveSlot(index, $state.save, $state.saveShot);
      // 同步「继续」用的最近存档，标题页行为不变
      save.saveGame($state.save);
      $state.showSaveSlots = false;
      // 存读档一族统一用 load.mp3
      $sound && $sound.play("se", "load.mp3");
      this.emit("message", ruleText("saveDone", { index: index + 1 }));
    } catch (error) {
      $sound && $sound.play("se", "sell.mp3");
      this.emit("message", ruleText("saveFail"));
    }
  },

  [loadFromSlot](index, { $state, $config, $sound }) {
    if (!Number.isInteger(index) || index < 0 || index >= save.SLOT_COUNT) {
      return;
    }
    const slot = save.loadSlot(index);
    if (!slot || !slot.save) {
      this.emit("message", ruleText("saveEmpty", { index: index + 1 }));
      return;
    }
    applyStoredSave($state, $config, $sound, slot.save);
    $state.showLoadSlots = false;
    // 读档不是「有代价的操作」，进层后的自动快照不该把读档本身再记一遍
    // （否则读第 4 位会把第 4 位自己刷新一遍，手动档读进来也会顶掉自动档）。
    $state.skipAutoOnce = true;
    this.emit("gotoMap", $state.save.mapId);
    // 读档音效放在 gotoMap 之后：gotoMap 一进来会 stopAll，先播会被清掉
    $sound && $sound.play("se", "load.mp3");
    this.emit("message", ruleText("loadDone", { index: index + 1 }));
  },

  // 录像回放的起点恢复：把录制时抓下的存档装回游戏。
  // 与玩家读档的区别是它不该覆盖第 4 位自动存档，用 skipAutoOnce 跳过；
  // gotoMap 落地后置 replayReady，回放器轮询这个标记再开始注入输入。
  [restoreSnapshot](data, { $state, $config, $sound }) {
    if (!data || !data.save || typeof data.save !== "object") {
      return false;
    }
    applyStoredSave($state, $config, $sound, data.save);
    $state.skipAutoOnce = true;
    $state.replayReady = false;
    const done = () => {
      $state.replayReady = true;
    };
    const result = this.emit("gotoMap", $state.save.mapId || data.mapId);
    if (result && typeof result.then === "function") {
      result.then(done, done);
    } else {
      done();
    }
    return true;
  },

  [clearSaveSlot](index, { $state }) {
    if (!Number.isInteger(index) || index < 0 || index >= save.SLOT_COUNT) {
      return;
    }
    try {
      save.clearSlot(index);
      this.emit("message", ruleText("clearDone", { index: index + 1 }));
    } catch (error) {
      this.emit("message", ruleText("clearFail"));
    }
  },

  [gotoMap](data, { $state, $loader, $sound, $render, $config }) {
    const mapId = getMapId(data);
    if (!mapId) {
      return;
    }
    // 自动存档不再在换层前拍：原来这里抓的画面还是「上一层」，存档内容也是
    // 旧层的坐标。改成进层、等新楼层画到画布上之后再截图存档（见 then 末尾）。
    // 读档触发的 gotoMap 仍用 skipAutoOnce 跳过，不会覆盖快照。
    // 换层先停掉上一层残留的 BGM/音效，避免新旧声音叠加。
    // 放在这里统一处理，而不是依赖各场景 onDestroy 里各自 pause：
    // Sound 的 canplay 回调异步触发，组件销毁时的 pause 可能被随后回调覆盖。
    $sound && $sound.stopAll();
    // 换层竞态：快速连续换层时，旧层请求晚到仍会把 $state.map 写成旧地图。
    // Loader 的 request token 只保护资源桶写入，调用方仍需自行丢弃过期回调。
    const token = ($state.gotoToken || 0) + 1;
    $state.gotoToken = token;
    const position = data && typeof data === "object" && data.position;
    // 落点：走楼梯换层要落在目标层那段楼梯上，而不是梯子旁边的空地。
    // arriveStair = "back" 由楼梯的 loadMap 事件传入（指回出发层的那一格），
    // arriveStair = "down" 由罗盘跳层传入（该层通往上一层的下楼梯）。
    const arrive = data && typeof data === "object" ? data.arriveStair : null;
    // 出发层要在覆盖 mapId 之前记下来，stairBackTo 靠它找接续的那一格
    const fromMapId = $state.mapId;
    let landing = position;
    return $loader.loadMap(mapId).then((map) => {
      if (token !== $state.gotoToken) {
        return; // 已有更新的换层请求，丢弃这次晚到的旧层数据
      }
      $state.map = map;
      if (arrive) {
        const stair =
          arrive === "back"
            ? stairBackTo(map, fromMapId)
            : entryStair(map, { maps: $loader.getResource("maps") || {}, mapId });
        if (stair) {
          landing = { ...(position || {}), x: stair.x, y: stair.y };
        }
      }
      // 同步存档层号：否则存档永远停留在初始 MT1，读档会回错层
      $state.save.mapId = mapId;
      // 同步换层，不再先置 null 再 setTimeout：过渡帧里 EventBlock 曾按旧 mapId
      // 注册到 blockRegistry，残留的错位块会让点按交互指向上一层。
      // 用递增 epoch 配合 <Window key> 强制重建，同层重进也能刷新场景。
      $state.mapEpoch = ($state.mapEpoch || 0) + 1;
      $state.mapId = mapId;
      // 旧层注册的图块一并清空，避免按旧 key 摸到上一层的块
      $state.blockRegistry = Object.create(null);
      const stats = $state.save.stats;
      if (stats && Array.isArray(stats.visited) && !stats.visited.includes(mapId)) {
        stats.visited.push(mapId);
      }
      // BGM 统一由换层入口管理：上面 stopAll 停掉旧声，这里播目标层的 BGM。
      // 不再由 Floor/ScrollText 各自播放，避免组件复用导致漏播或旧声复活。
      if (map && map.bgm && $sound) {
        $sound.play("bgm", map.bgm);
      }
      // 进层音效：与 BGM 同步播，stopAll 已在上面执行过，不会被清掉
      if (map && $sound) {
        $sound.play("se", "floor.mp3");
      }
      if (landing) {
        // 损坏存档里 position 可能是 null，Object.assign 会抛异常打断整条换层链。
        if (!$state.save.position || typeof $state.save.position !== "object") {
          $state.save.position = {};
        }
        Object.assign($state.save.position, landing);
      }
      // 进层自动存档：状态已经全部落地，但画面这一帧还是旧的（Loading 遮罩 /
      // 上一层残影）。等两帧让新楼层画完，再抓缩略图写第 4 位——缩略图里就是
      // 「刚进来的这一层」，读档也会回到这一层的入口，而不是上一层。
      const raf = typeof window !== "undefined" && typeof window.requestAnimationFrame === "function"
        ? (cb) => window.requestAnimationFrame(cb)
        : (cb) => setTimeout(cb, 16);
      let framesLeft = 2;
      const snapshotWhenPainted = () => {
        raf(() => {
          // 等待期间又换层/回标题了：这次快照作废，交给最新那次
          if (token !== $state.gotoToken || $state.mapId !== mapId) {
            return;
          }
          if (framesLeft > 0) {
            framesLeft -= 1;
            snapshotWhenPainted();
            return;
          }
          snapshotAuto($state, $render, $config);
          // 进层自动剧情（地图 JSON 的 onEnter）放在快照之后：自动存档的缩略图
          // 里不该混进对话框。是否重放由数据自己用 flag 兜——这里不做去重，
          // 否则读档进同一层时那句「封印没解开」就再也看不到了。
          const enter = pickEnterEvents(map, $state);
          if (enter) {
            runEnterEvents(this, enter);
          }
        });
      };
      snapshotWhenPainted();
    })
    .catch(() => {
      // 过期请求的失败不再打扰玩家（新层可能已成功加载）
      if (token !== $state.gotoToken) {
        return;
      }
      // Loader 已经打印了具体错误；这里给玩家一个可见反馈，
      // 并消化 Promise 避免 unhandled rejection 把控制台刷红。
      // 进层快照没拍成，就别把 skipAutoOnce 留到下一次战斗去吞快照。
      $state.skipAutoOnce = false;
      this.emit("message", ruleText("mapLoadFail"));
    });
  },

  [gotoTitle](data, { $state, $sound }) {
    $sound && $sound.stopAll();
    $state.mapId = null;
    $state.battleBlockKey = null;
    // 回到标题必须清空所有弹窗：不同来源触发 gotoTitle（关于弹窗的返回标题、
    // 通关回标题等）如果各自清理，很容易漏掉某个面板，让弹窗残留在标题页上。
    $state.showAbout = false;
    $state.showConfig = false;
    $state.showEnemyInfo = false;
    $state.showCompass = false;
    $state.showShopList = false;
    $state.showSaveSlots = false;
    $state.showLoadSlots = false;
    $state.showInventory = false;
    $state.showFloorInfo = false;
    $state.shopId = null;
    $state.showBattle = false;
  },

  [openShop](shopId, { $state, $event, $loader }) {
    // 商店本身也是模态层：打开前先关掉面板，避免商店叠在面板上。
    closeAllModals($state, $event);
    return $loader.loadShop(shopId).then(() => {
      // loadShop 是异步的。若加载期间用户抢先打开了面板，就让面板占着——
      // 否则商店会在面板之上"复活"，两个模态层互相吞点击。
      if (anyModalOpen($state)) {
        return;
      }
      $state.shopId = shopId;
    });
  },
  [closeShop](data, { $state }) {
    $state.shopId = null;
  },

  // 地图事件 DSL 用到的处理器
  [loadMap](data, mixin, next) {
    // 楼梯换层的落点交给 gotoMap 按「目标层指回本层的楼梯」现算，
    // 地图 JSON 里写的 position 只作为找不到楼梯时的兜底。
    const payload =
      data && typeof data === "object" ? { ...data, arriveStair: "back" } : data;
    return this.emit("gotoMap", payload, next);
  },

  // 批量预加载全部楼层地图：把 Maps 下所有 json 拉取合并进 maps 缓存表，
  // 完成后再接事件链后续步骤。已缓存的层不会重复请求。
  [loadMaps](data, { $loader }, next) {
    const ids = data && typeof data === "object" && Array.isArray(data.maps) ? data.maps : null;
    return $loader.loadMaps(ids).then(() => {
      next && next();
    });
  },

  [setSave](data, { $state }, next) {
    save.setSave($state, data);
    next && next();
  },

  [checkSave](data, { $state }) {
    return save.checkSave($state, data);
  },

  [setSaveByStr](data, { $state }, next) {
    save.setSaveByStr($state, data);
    next && next();
  },

  [checkSaveByStr](data, { $state }) {
    return save.checkSaveByStr($state, data);
  },

  // 有前置条件的门/入口：条件不满足时弹提示并返回 false，
  // EventBlock 据此中止事件链，Floor 的 Door 分支据此拒绝让主角踩上去。
  // data 可以是条件字符串（"flags.sealOpen:1"），也可以是
  // { check, message } 对象以自定义提示文案。
  // 用途：MT23s 的花形门必须先在第 22 层解开封印，否则直通终点就是假解锁。
  [requireFlag](data, { $state, $sound }) {
    const check = typeof data === "string" ? data : data && data.check;
    if (!check) {
      return true;
    }
    if (save.checkSaveByStr($state, check)) {
      return true;
    }
    $sound && $sound.play("se", "sell.mp3");
    this.emit("message", ruleText((data && data.message) || "sealedBlocked"));
    return false;
  },

  // 按地图坐标移除地形/事件，存档后仍然生效。
  // 地图 DSL 里的 removeBlock data 是 [x,y] 数组（如 MT2 战士守门），
  // 而 EventBlock 内建事件传的是 "mapId,x,y" 字符串，两种都要兼容。
  [removeBlock](key, { $state }, next) {
    const realKey = Array.isArray(key)
      ? getBlockKey($state.mapId || $state.save.mapId, key[0], key[1])
      : key;
    const block = ($state.blockRegistry || {})[realKey];
    // 门类图块（钢门/花形门/钥匙门）：先播放开门动画（门板/栅栏渐隐），
    // 动画播完由 openDoor 内部再次触发 removeBlock 真正持久化摘除；这里照常
    // 续接事件链，让同批的几扇门一起开门，而不是排队等前一扇动画放完。
    // doorOpened 标记区分首次开门与二次摘除：二次进来直接走 markDestroyed。
    if (
      block && block.data && /Door$/.test(block.data.name)
      && typeof block.openDoor === "function" && !block.doorOpened
    ) {
      block.openDoor();
      if (next) next();
      return;
    }
    // 击倒动画播放中：先不持久化摘除，避免 Floor 提前把动画节点过滤掉；
    // 动画结束定时器会再次触发 removeBlock 真正摘除自身格。
    if (block && block.defeatAnim) {
      if (next) next();
      return;
    }
    markDestroyed($state, realKey, next);
  },

  // 地图 DSL 的 enemy 事件：data 是敌人 id 字符串（如 "yellowKnight"），
  // 需从图集取完整敌人数据再走 battle，并接上后续事件链（如守门战士清掉两扇门）。
  [enemy](data, { $state, $loader, $sound }, next) {
    const sprites = $loader.getResource("sprites");
    const enemies = sprites.enemys;
    // 终局 Boss 放在 boss.json，不在 enemys.json；按 id 查不到时回退到 boss 桶。
    // 条目内不再冗余写 id，这里把外层 key（英文 id）补回，供战斗回查行号与叫声匹配。
    const rawEnemy = typeof data === "string"
      ? enemies[data] || (sprites.boss && sprites.boss[data])
      : data;
    const enemyData = rawEnemy ? { id: data, ...rawEnemy } : rawEnemy;
    if (!enemyData) {
      next && next();
      return;
    }
    return startBattle(this.emit.bind(this), clone(enemyData), { $state, $sound }, next);
  },

  // DSL：移除另一张地图上的图块，如 MT4 小偷剧情开 MT2 的门 / 修 MT18 的路
  [removeMapBlock](data, { $state }, next) {
    if (!data || !data.mapId || !data.position) {
      next && next();
      return;
    }
    markDestroyed(
      $state,
      getBlockKey(data.mapId, data.position.x, data.position.y),
      next
    );
  },

  // 战斗：enemy 是地图上的敌人数据，next 是战斗结束后的回调
  [battle](enemy, { $state, $sound }, next) {
    return startBattle(this.emit.bind(this), enemy, { $state, $sound }, next);
  },

  [closeBattle](data, { $state }) {
    $state.showBattle = false;
    $state.enemy = null;
    $state.battleCallback = null;
    $state.battleBlockKey = null;
  },
};

