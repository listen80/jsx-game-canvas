import { getBlockKey, isKeyDoor, isSolidTerrain, DARK_WALL, ARROW_DIRS, ARROW_GLYPHS } from "@/utils/block";
import { FONT_FAMILY } from "Engine";
import { blockDisplayName, ruleText, terrainRule } from "@/utils/rules";
import { isBattleFailed } from "@/utils/battle";
import { convertPropertyStr, isMultiply } from "@/utils/format";
import { saveAuto } from "@/utils/save";
import { TITLE_FONT } from "@/ui/modal/theme";

// 属性中文名：拾取红宝石/血瓶等 update 类道具时拼「攻击+3」这类反馈。
// 内联常量，避免运行时再拉一份配置 JSON。
const PROPERTY_NAMES = {
  hero: "勇士",
  lv: "等级",
  money: "金币",
  hp: "生命",
  atk: "攻击",
  def: "防御",
  exp: "经验",
  yellowKey: "黄钥匙",
  blueKey: "蓝钥匙",
  redKey: "红钥匙",
  boxKey: "钥匙盒",
};

// 把 property 字符串（如 "hero.atk:3" 或 "items.yellowKey:1;blueKey:1"）
// 拼成可读的「攻击+3、黄钥匙+1」文案。
function describeProperty(property) {
  if (!property || typeof property !== "string") {
    return "";
  }
  const parsed = convertPropertyStr(property);
  const parts = [];
  Object.keys(parsed).forEach((context) => {
    Object.entries(parsed[context] || {}).forEach(([key, value]) => {
      if (!value) {
        return;
      }
      const name = PROPERTY_NAMES[key] || key;
      // 倍数项（hero.hp:*2）：原版圣水/十字架按比例成长，显示成「生命×2」，
      // 不能走 +N 的文案，否则会出现「生命+1.3333」这种让人误解的数字。
      if (isMultiply(value)) {
        const ratio = Math.round(value.mul * 100) / 100;
        parts.push(`${name}×${ratio}`);
        return;
      }
      parts.push(`${name}${value > 0 ? "+" : ""}${value}`);
    });
  });
  return parts.join("、");
}

// 开门动画：animates 图集里每种门都有 4 帧（门逐渐收窄变透明）。
// 第一帧与 terrains 里的静态门像素一致，切换时没有跳变。
const DOOR_FRAME_COUNT = 4;
const DOOR_FRAME_MS = 90;

// 怪物击倒动画：胜利后在怪物格上播放的 X 标记时长（毫秒）。
// 动画期间怪物图元逐渐透明，X 叉号由小放大；播完才把图块持久化摘除。
const DEFEAT_ANIM_MS = 520;

// 图集抽帧尺寸（单位：格）。绝大多数图集是 32px/格，boss 例外：
// 192x192 里排着 2 帧 × 2 只（魔龙/血影），每帧 96px（3x3 格）。
// 按 32px 抽 boss 帧只能切到左上角一小块，MT24 的魔龙就显示成一个红斑。
const FRAME_SCALE = { boss: 3 };

function transform(value, $loader) {
  const mapInfo = $loader.getResource("mapping")[value];
  // 数据竞态 / 脏格值在 mapping 里查不到时，先按空图元返回，不能直接解构崩溃。
  if (!mapInfo) {
    return { type: "terrains", name: null, image: null, sy: 0, cnName: "", maxTick: 1 };
  }
  const { type, name } = mapInfo;
  // 暗墙/单向箭头没有图集数据（sprites.terrains 里查不到，直接解构会崩）：
  // 暗墙渲染为空（隐形障碍，撞上后揭示为黄墙），箭头用文字符号绘制。
  if (type === "terrains" && (name === DARK_WALL || ARROW_DIRS[name])) {
    return {
      type,
      name,
      image: null,
      sy: 0,
      cnName: name === DARK_WALL ? "暗墙" : "单向门",
      maxTick: 1,
    };
  }
  const spriteTable = $loader.getResource("sprites")[type];
  const spritesInfo = spriteTable && spriteTable[name];
  // 图集表里缺该条目（竞态/未收录）时同样按空图元兜底，避免展开与取值崩溃。
  if (!spritesInfo) {
    return { type, name, image: null, sy: 0, cnName: name, maxTick: 1 };
  }

  const typeToMaxTick = {
    animates: 4,
    terrains: 1,
    items: 1,
    npcs: 2,
    // mapping.dat 里怪物类型是 enemys（复数），原写成 enemy 导致怪物
    // 拿不到帧数、动画永远停在 sx=0
    enemys: 2,
    // boss 图集同样有两帧待机动画（魔龙/血影），MT24 的终局 Boss
    boss: 2,
  };
  // 门（钥匙门 / 实心门）图集虽挂在 animates 下，但 4 帧是「闭合→半开→大开→门洞」
  // 的开门序列：静态必须停第一帧闭合态，开门动画由 doorAnim 推进 0→3，不能循环播放。
  // door 标记由规则表显式声明；solid 只代表「撞上去过不去」，不代表是门——
  // 四网也是 solid 阻挡墙，但 4 帧是循环待机动画，不能被当成门钉死在第一帧。
  const isDoor = isKeyDoor(name) || terrainRule(name).door === true;
  const maxTick = isDoor ? 1 : typeToMaxTick[type] || 1;
  // 图集行序按表内键下标取（记录里不再存冗余 sy）；boss 帧尺寸 3x3，sy 也要按帧尺寸换算，
  // 否则第二只 boss（血影）会抽到魔龙的第一帧。
  const frameScale = FRAME_SCALE[type] || 1;
  const row = Math.max(0, Object.keys(spriteTable).indexOf(name));

  const data = {
    ...spritesInfo,
    id: name,
    image: type,
    sy: row * frameScale,
    frameScale,
    spixelRatio: { swidth: frameScale, sheight: frameScale },
    type,
    name,
    cnName: spritesInfo.name,
    maxInterval: 10,
    maxTick,
  };

  return data;
}

export default {
  name: "EventBlock",
  onCreate() {
    // Floor 带 key=mapId，换层会重建此实例，onCreate 用当前层 props 算 key
    this.value = this.props.value;
    this.key = getBlockKey(this.$state.mapId, this.props.x, this.props.y);
    if (this.value) {
      this.data = transform(this.props.value, this.$loader);
      this.event = this.props.event || this.props.events;
    } else {
      this.event = this.props.event || this.props.events;
    }
    // 帧动画：怪物/NPC 两帧、animates 四帧。createLoop 由引擎每帧 render 驱动，
    // interval 控制切帧速度（约 8 帧切一次 ≈ 130ms），不会让整棵树重建变慢。
    this.spriteFrames = this.data && this.data.maxTick > 1
      ? this.createLoop(0, this.data.maxTick - 1, 1, 8)
      : null;
    // 暗墙已揭示过的（读档/换层回来）：直接按黄墙渲染，保持可见
    if (this.data && this.data.name === DARK_WALL
      && this.$state.save.revealedDarkWalls?.[this.key]) {
      this.revealAsWall();
    }
    // 开门动画状态：{ start, row }。animates 图集里每种门都有 4 帧
    //（门逐渐收窄变透明），第一帧与 terrains 的静态门完全一致。
    this.doorAnim = null;
    this.doorTimer = null;
    // 击倒动画状态：{ start }。胜利后在怪物格上播 X 标记，播完再摘除。
    this.defeatAnim = null;
    this.defeatTimer = null;
    this.defeatParticleTimer = null;
    this.$event.emit("registerBlock", { key: this.key, block: this });
  },

  // 同格候选图块按 when / unless 切换（16 层封印师 ↔ 普通方块、24 层魔龙 ↔ 血影）
  // 时 diff 会按同一个 key 复用实例，onCreate 不会重跑。这里按新 value 重建
  // data / 抽帧 / 渲染缓存，否则实例一直画旧图元、事件链也停在旧的那一套。
  onUpdate(props, prevProps) {
    const nextValue = props.value;
    const nextEvent = props.event || props.events;
    if (nextValue === prevProps.value && nextEvent === (prevProps.event || prevProps.events)) {
      return;
    }
    this.value = nextValue;
    this.key = getBlockKey(this.$state.mapId, props.x, props.y);
    this.data = nextValue ? transform(nextValue, this.$loader) : null;
    this.event = nextEvent;
    this.spriteFrames = this.data && this.data.maxTick > 1
      ? this.createLoop(0, this.data.maxTick - 1, 1, 8)
      : null;
    // 换图元时开门动画/缓存都要作废，否则会画上一套图集切出来的帧
    if (this.doorTimer) {
      clearTimeout(this.doorTimer);
      this.doorTimer = null;
    }
    this.doorAnim = null;
    if (this.defeatTimer) {
      clearTimeout(this.defeatTimer);
      this.defeatTimer = null;
    }
    if (this.defeatParticleTimer) {
      clearTimeout(this.defeatParticleTimer);
      this.defeatParticleTimer = null;
    }
    this.defeatAnim = null;
    this.defeated = false;
    this.$renderCache = null;
    this.$renderCacheKey = null;
    this.$event.emit("registerBlock", { key: this.key, block: this });
  },

  onDestroy() {
    // 开门动画期间换层：立刻完成开门（钥匙已扣，门必须真的消失），
    // 否则玩家回来会发现门还在、钥匙却没了。
    if (this.doorTimer) {
      clearTimeout(this.doorTimer);
      this.doorTimer = null;
      this.$event.emit("removeBlock", this.key);
    }
    // 击倒动画期间换层：动画未播完就摘除，避免定时器回到已销毁的实例上写状态。
    if (this.defeatTimer) {
      clearTimeout(this.defeatTimer);
      this.defeatTimer = null;
      this.$event.emit("removeBlock", this.key);
    }
    if (this.defeatParticleTimer) {
      clearTimeout(this.defeatParticleTimer);
      this.defeatParticleTimer = null;
    }
    // 同层 gotoMap 会先重建新块、再销毁旧块；两者 key 相同。
    // 旧块若无条件 unregister，会把刚注册的新块一起删掉，导致地图可点块全丢。
    const current = this.$state.blockRegistry && this.$state.blockRegistry[this.key];
    if (current === this) {
      this.$event.emit("unregisterBlock", this.key);
    }
  },

  // 执行事件链。list/i 为局部游标，不改写 this.event：
  // 原实现把 if 分支直接赋给 this.event，导致分支执行完就丢失后续事件，
  // 且再次触发时永远重放同一分支（仙子的多段条件对话因此错乱）。
  // 返回 false 表示事件拒绝这次进入（例如检查不通过、无钥匙）。
  // 任何同步 handler 显式返回 false 都会中止事件链，Floor 据此不让主角上格。
  runEvent(i = 0, list = this.event, done = null) {
    const e = list && list[i];
    if (!e) {
      done && done();
      return true;
    }
    const { data, type, condition, yes, no } = e;
    const next = () => this.runEvent(i + 1, list, done);
    // 战斗类事件带上当前图块 key，战斗失败时据此记录/拦截同一只怪。
    if (type === "battle" || type === "enemy") {
      // 击倒动画播放期间：怪已被击败，不再重复触发战斗/重复结算。
      if (this.defeated) return false;
      this.$state.battleBlockKey = this.key;
    }
    if (type === "if") {
      // 原地图数据里 MT22 把否定分支写成 false 而不是 no，两种都兼容
      const branch = this.$event.emit("checkSaveByStr", condition) ? yes : no || e.false;
      if (Array.isArray(branch) && branch.length) {
        // 分支里的对话/战斗是异步的：把 next 作为 done 交给内层，等整条分支
        // （含翻页/战斗结束）走完才续接外层后续事件。绝不能在这里再调 next，
        // 否则外层事件会在对话还没读完时就全部跑完（标志位、后续对话全乱）。
        return this.runEvent(0, branch, next);
      }
      return next();
    } else if (type === "battle" || type === "enemy") {
      // 战斗是异步的：战斗面板关闭后才会执行回调，继续后续事件。
      // 地图 DSL 里守门怪用的是 enemy（data 为怪物 id），和 battle 一样必须
      // 把 next 交给 handler；否则门会在战斗还没打完时就被提前移除。
      // 若怪物已被标记为战败，handler 返回 false，这里必须原样回传，
      // 让 Floor 知道这次进入被拒绝，不要让主角踩上怪物格。
      const result = this.$event.emit(type, data, next);
      return result === false ? false : true;
    } else if (type === "removeSelf" || type === "removeBlock") {
      // DSL 的 removeBlock/removeSelf 可带 [x,y] 坐标（如 MT2 战士清门、MT4 小偷修路）；
      // 无 data 时才是移除自身。原实现无条件 emit this.key，忽略 data。
      this.$event.emit("removeBlock", data || this.key, next);
      return true;
    } else if (type === "talk") {
      // 对话是异步的：全部翻页读完后再继续事件链。
      // 同时把触发对话的图块交给对话盒：头像应当是「谁在跟你说话」，
      // 而不是从台词里的「名字：」前缀反推 —— 台词常常只写「……」，
      // 或者干脆没有前缀，靠前缀猜会认错人、也认不出新 NPC。
      this.$state.talkSource = this.data
        ? {
          type: this.data.type,
          image: this.data.image,
          sy: this.data.sy || 0,
          frameScale: this.data.frameScale || 1,
          name: this.data.cnName || this.data.name,
        }
        : null;
      this.$event.emit("talk", data, next);
      return true;
    } else if (type === "playSound") {
      // 音效事件把文件名放在 name 字段，传整个事件对象让 handler 取用
      this.$event.emit("playSound", e);
      return next();
    }
    // 通用事件统一由这里推进：不把 next 传给 handler。setSaveByStr/getItems
    // 等 handler 收到 undefined 就不会自己调 next，避免了双重推进（对话重复、
    // 标志位被跳过）。异步续接只走上面的 battle/talk/removeBlock 专用分支。
    // handler 显式返回 false 仍可中止事件链。
    if (this.$event.emit(type, data) === false) {
      return false;
    }
    // 后续事件的返回值必须继续上抛：链尾的 requireFlag 失败时，
    // 若这里吞掉 next() 的 false，主角会照样踩上这一格（21 层双条件楼梯
    // 就是「有杖、没杀魔王」也能上 22 层的根因）。
    return next() === false ? false : true;
  },

  // 暗墙揭示：换成黄墙的图块数据（mapping 值 1），本层立即重画为可见墙。
  // 持久化由 Floor 写 save.revealedDarkWalls，EventBlock.onCreate 读取还原。
  revealAsWall() {
    this.data = transform(1, this.$loader);
    this.spriteFrames = null;
  },

  // 开门动画：animates 图集里每种门都有 4 帧（列 0→3，门逐渐收窄变透明）。
  // 第一帧与 terrains 里的静态门像素完全一致，切过去没有跳变。
  openDoor() {
    // 已开过的门不再重复开门：removeBlock 播完动画后的二次回调靠这个标记放行，
    // 直接走持久化摘除，避免被门类分支再次 openDoor 形成死循环。
    if (this.doorOpened) return;
    this.doorOpened = true;
    const animates = (this.$loader.getResource("sprites") || {}).animates || {};
    const info = animates[this.data.name];
    // 图集行序按表内键下标取（记录里不再存冗余 sy）
    const animOrder = Object.keys(animates);
    this.doorAnim = {
      start: Date.now(),
      sy: info ? Math.max(0, animOrder.indexOf(this.data.name)) : null,
    };
    // 动画播完门才消失，期间门仍然实心（人物站在门前，不会踩进门格）
    this.doorTimer = setTimeout(() => {
      this.doorTimer = null;
      this.doorAnim = null;
      this.$event.emit("removeBlock", this.key);
    }, DOOR_FRAME_COUNT * DOOR_FRAME_MS);
  },

  // 怪物击倒动画：胜利后由战斗流程调用（快速战斗结算后 / 正常战斗弹窗关闭后）。
  // 先在怪物格上播 X 标记，播完才把图块持久化摘除；动画期间不再触发战斗。
  playDefeatAnim() {
    if (this.defeatAnim || this.defeated) return;
    this.defeated = true;
    this.defeatAnim = { start: Date.now() };
    // 在怪物倒地的格子喷发击倒粒子：主爆 + 中段余烬两波，地图上能看清落点。
    const px = this.props.x;
    const py = this.props.y;
    const particles = this.$render && this.$render.particles;
    if (particles) {
      particles.emit(px, py, { count: 14, color: "#ff6a4d", speed: 2.2, life: 500, size: 0.13 });
      this.defeatParticleTimer = setTimeout(() => {
        this.defeatParticleTimer = null;
        particles.emit(px, py, { count: 6, color: "#ffb066", speed: 1.1, life: 420, size: 0.1 });
      }, 180);
    }
    this.defeatTimer = setTimeout(() => {
      this.defeatTimer = null;
      this.defeatAnim = null;
      this.$event.emit("removeBlock", this.key);
    }, DEFEAT_ANIM_MS);
  },

  // 当前地图自带的规则覆盖（地图 JSON 的 rules 字段），没有就交给全局规则表。
  mapRules() {
    const maps = this.$loader.getResource("maps") || {};
    return (maps[this.$state.mapId] && maps[this.$state.mapId].rules) || null;
  },

  // 撞门时的钥匙判定：有钥匙就开门（播动画），没钥匙弹提示。
  // 需要哪把钥匙、钥匙的中文名、缺钥匙时说什么，全部取自 Data/rules.json
  // 的 terrains.<门名>，代码只按配置执行。
  // 返回 true = 事件已受理（门会打开），false = 拒绝（没有钥匙）。
  tryOpenDoor() {
    const { name } = this.data;
    const rule = terrainRule(name, this.mapRules());
    const key = rule.keyItem || `${name.slice(0, -4)}Key`;
    if (this.doorAnim) {
      // 开门动画进行中：不再重复扣钥匙，也不重复触发
      return false;
    }
    if (this.$state.save.items[key]) {
      // 开门消耗钥匙不可逆，扣钥匙前先写自动存档（误开错的门可从第 4 位取回）
      saveAuto(this.$state.save);
      this.$state.save.items[key]--;
      this.$sound.play("se", "door.mp3");
      this.openDoor();
      return true;
    }
    // 开门失败（缺钥匙）：与全局失败提示统一用 sell.mp3
    this.$sound && this.$sound.play("se", "sell.mp3");
    this.$event.emit(
      "message",
      ruleText(rule.blockedMessage || "keyDoorLocked", { key: rule.keyName || "钥匙" })
    );
    return false;
  },

  onBump() {
    if (!this.data) {
      return false;
    }
    const { type, enemy, name } = this.data;
    if (this.event) {
      return this.runEvent();
    }

    if (type === "enemys" || type === "boss") {
      // boss（魔龙/血影）与 monsters 一样必须走战斗链。原实现只认 enemys，
      // 玩家可直接踩过 MT24 的魔龙格，终局 Boss 形同虚设。
      this.event = [
        {
          type: "battle",
          data: this.data,
        },
        {
          type: "removeBlock",
          data: this.key,
        },
      ];
      // 战败过的怪物会在这里被拦截：必须把 false 传给 Floor，
      // 否则主角会踩上怪物格却没有进入战斗。
      return this.runEvent();
    } else if (type === "items") {
      // 道具定义放在图集数据里；save.items 只记录持有数量
      const item = this.$loader.getResource("sprites").items[name];
      if (!item) {
        return false;
      }
      const { type, property } = item;
      // 拾取音效由 getItem handler 统一发（special → constants.mp3，
      // 其余 → item.mp3），这里不再单独播，避免一次拾取响两遍。
      if (type === "normal" || type === "special") {
        // special 里带 property 的（圣水：当前生命翻倍）也要把效果写进提示，
        // 否则玩家只看到「获得圣水」，不知道生命已经变了。
        const detail = type === "special" ? describeProperty(property) : "";
        this.event = [
          {
            type: "message",
            data: `获得${item.name}${detail ? `（${detail}）` : ""}`,
          },
          {
            type: "getItem",
            data: name,
          },
          {
            type: "removeBlock",
            data: this.key,
          },
        ];
        this.runEvent();
      } else if (type === "update") {
        // 显示获得反馈：原实现只静默改数值，玩家不知道捡到了什么。
        const detail = describeProperty(property);
        // update 类道具（剑/盾/宝石/药水）拾取即生效，但物品栏按 save.items
        // 高亮，这里同步落账一笔持有数，否则装备栏永远 0/N 全暗。
        this.event = [
          {
            type: "message",
            data: `获得${item.name}${detail ? `（${detail}）` : ""}`,
          },
          {
            type: "setSaveByStr",
            data: property,
          },
          {
            type: "getItem",
            data: name,
          },
          {
            type: "removeBlock",
            data: this.key,
          },
        ];
        this.runEvent();
      }
      return true;
    }
    // 门类（钥匙门 / 实心门）：图集已迁到 animates，按名称与规则判定，不再绑定 terrains 类型。
    // 钥匙门撞门先判钥匙：有钥匙扣钥匙 + 播开门动画（门在动画播完后才消失，期间仍实心）；
    // 没钥匙弹提示，人物停在门前。实心门不带钥匙逻辑，就是一面墙。
    // 带事件链的（MT10 可撞开的钢门、MT23s 校验三杖的花形门）在上面 `if (this.event)` 已处理过，
    // 走到这里说明它真的挡死了（如 MT2 等小偷来开的那扇）。
    // 说什么由规则表 terrains.<name>.blockedMessage 决定（空串则不吭声）。
    if (isKeyDoor(name)) {
      return this.tryOpenDoor();
    }
    if (isSolidTerrain(name)) {
      const rule = terrainRule(name, this.mapRules());
      const message = rule.blockedMessage === undefined ? "blocked" : rule.blockedMessage;
      this.$event.emit("message", ruleText(message, { name: blockDisplayName(name) }));
      return false;
    }
    return true;
  },

  onClick(e) {
    // 阻止冒泡到 Floor.onMapClick 造成重复寻路
    e.cancelBubble = true;
    // 先走到图块所在格，落格后再触发事件（Floor.updateTween）
    const floor = this.$state.floorRef;
    if (floor && floor.interactBlock) {
      floor.interactBlock(this.props.x, this.props.y);
    } else {
      // 兜底：拿不到 Floor 时保持旧行为，直接触发
      this.onBump();
    }
    return true;
  },

  render() {
    if (!this.value || this.$state.save.mapsDestroyTerrains?.[this.key]) {
      // 清掉缓存：块被拆除后若再回来（读档/同层重建），不要吐出旧 vnode
      this.$renderCache = null;
      this.$renderCacheKey = null;
      return null
    }
    const { x, y } = this.props;
    // boss 图集一帧 3x3 格，其余 1x1。位置按「底部居中」锚定：
    // 魔龙站在 (6,4)，画面向上向左各撑出去，正好填满铁门内 3x3 的空地。
    const scale = (this.data && this.data.frameScale) || 1;
    // 暗墙/单向箭头没有图集数据：暗墙渲染为空（隐形障碍，撞上才揭示），
    // 箭头用方向符号绘制。容器保留 onClick，点击寻路照常可达。
    if (this.data && this.data.image === null) {
      const glyph = ARROW_GLYPHS[this.data.name];
      const arrowKey = `arrow:${glyph || ""}:${x}:${y}`;
      if (this.$renderCacheKey === arrowKey && this.$renderCache) {
        return this.$renderCache;
      }
      this.$renderCacheKey = arrowKey;
      const size = { height: scale, width: scale };
      this.$renderCache = (
        <view
          position={{ x, y }}
          onClick={this.onClick}
        >
          {glyph ? (
            <view
              text={glyph}
              size={size}
              style={{ font: TITLE_FONT, textAlign: 'center', fillStyle: '#c8a45a' }}
            />
          ) : (
            <view size={size}></view>
          )}
        </view>
      );
      return this.$renderCache;
    }
    const failedMonster = this.data?.image === "enemys" && isBattleFailed(this.$state, this.key);
    // 开门动画中：改画 animates 图集的门帧（列 0→3，门逐渐收窄变透明）。
    // 动画结束后 doorAnim 置空，门由 removeBlock 从地图上摘掉。
    let image = this.data.image;
    let sx = (this.spriteFrames ? this.spriteFrames() : 0) * scale;
    let sy = this.data.sy;
    if (this.doorAnim) {
      const frame = Math.min(
        DOOR_FRAME_COUNT - 1,
        Math.floor((Date.now() - this.doorAnim.start) / DOOR_FRAME_MS)
      );
      image = "animates";
      sx = frame;
      sy = this.doorAnim.sy != null ? this.doorAnim.sy : this.data.sy;
    }
    // 击倒动画进度 t（0→1）：怪物图元逐渐透明，X 叉号放大后淡出。
    let defeatProgress = -1;
    if (this.defeatAnim) {
      defeatProgress = Math.min(1, (Date.now() - this.defeatAnim.start) / DEFEAT_ANIM_MS);
    }
    // 怪物图元透明度：战败灰显；击倒动画期间由 1 降到 0.25。
    const bodyAlpha = failedMonster
      ? 0.45
      : defeatProgress >= 0
        ? 1 - 0.75 * defeatProgress
        : 1;
    // 静态格（墙/门/道具/无动画怪）每帧 JSX 结构完全一样。缓存 vnode 直接复用，
    // 避免 150+ 格 × 每帧新建 props 对象造成的 GC 尖峰——拾取/战斗时更明显。
    // 击倒动画按 20 档量化进度进 cacheKey：动画期间每档重画，静止后命中缓存。
    const defeatBucket = defeatProgress >= 0 ? Math.floor(defeatProgress * 20) : -1;
    const cacheKey = `${image}|${sx}|${sy}|${failedMonster ? 1 : 0}|${scale}|${defeatBucket}`;
    if (this.$renderCacheKey === cacheKey && this.$renderCache) {
      return this.$renderCache;
    }
    this.$renderCacheKey = cacheKey;
    const size = { height: scale, width: scale };
    // 击倒期间身体随进度往下一沉（0.14 格），配合淡出做出倒地感。
    const slump = defeatProgress >= 0 ? 0.14 * defeatProgress : 0;
    const anchor = { x: -(scale - 1) / 2, y: -(scale - 1) + slump };
    // X 叉号透明度：前 1/4 快速浮现，末段 1/3 淡出。
    const crossAlpha = defeatProgress >= 0
      ? Math.min(1, defeatProgress / 0.25) * (1 - Math.max(0, (defeatProgress - 0.7) / 0.3))
      : 0;
    const crossSize = { width: scale, height: scale };
    const crossFont = `${Math.round(18 + 14 * defeatProgress)}px ${FONT_FAMILY}`;
    this.$renderCache = (
      <view
        position={{ x, y }}
        onClick={this.onClick}
      >
        {/* 直接按 sposition.sx 抽帧：Animate 组件写的是 style.sx，而引擎只读
            sposition.sx，所以它即使启用也不会动；这里用实例内 loop 驱动帧号。
            spixelRatio 决定从图集里切多大一块：boss 一帧 3x3 格，必须一起放大，
            否则尺寸对了、内容还是 32px 的左上角切片。 */}
        <view
          position={anchor}
          size={size}
          image={image}
          sposition={{ sx, sy }}
          spixelRatio={this.data.spixelRatio}
          // 战败过的怪物灰显，提示玩家它已不可再攻击
          style={{ globalAlpha: bodyAlpha }}
        ></view>
        {/* 击倒标记：怪物身上叠加的红色 X 叉号，动画结束后随图块一起摘除 */}
        {defeatProgress >= 0 && crossAlpha > 0 && (
          <view
            position={{ x: 0, y: 0 }}
            size={crossSize}
            text="×"
            style={{
              font: crossFont,
              textAlign: "center",
              textBaseline: "middle",
              fillStyle: "#ff5a4d",
              globalAlpha: crossAlpha,
            }}
          />
        )}
      </view>
    );
    return this.$renderCache;
  },
};
