import { getBlockKey, KEY_DOORS } from "@/utils/block";
import { isBattleFailed } from "@/utils/battle";
import { convertPropertyStr } from "@/utils/format";

// 属性中文名：拾取红宝石/血瓶等 update 类道具时拼「攻击+3」这类反馈。
// 与 Data/propertyNames.json 保持一致，但内联常量避免运行时加载依赖。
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
  greenKey: "绿钥匙",
  steelKey: "钢钥匙",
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
      parts.push(`${name}${value > 0 ? "+" : ""}${value}`);
    });
  });
  return parts.join("、");
}

// 开门动画：animates 图集里每种门都有 4 帧（门逐渐收窄变透明）。
// 第一帧与 terrains 里的静态门像素一致，切换时没有跳变。
const DOOR_FRAME_COUNT = 4;
const DOOR_FRAME_MS = 90;

function transform(value, $loader) {
  const mapInfo = $loader.getResource("mapping")[value];
  const { type, name } = mapInfo;
  const spritesInfo = $loader.getResource("sprites")[type][name];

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
  const maxTick = typeToMaxTick[type] || 1;

  const data = {
    ...spritesInfo,
    image: type,
    sy: spritesInfo.sy,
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
    // 开门动画状态：{ start, row }。animates 图集里每种门都有 4 帧
    //（门逐渐收窄变透明），第一帧与 terrains 的静态门完全一致。
    this.doorAnim = null;
    this.doorTimer = null;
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
    this.$event.emit("unregisterBlock", this.key);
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
      // 对话是异步的：全部翻页读完后再继续事件链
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
    next();
    return true;
  },

  // 开门动画：animates 图集里每种门都有 4 帧（列 0→3，门逐渐收窄变透明）。
  // 第一帧与 terrains 里的静态门像素完全一致，切过去没有跳变。
  openDoor() {
    const animates = (this.$loader.getResource("sprites") || {}).animates || {};
    const info = animates[this.data.name];
    this.doorAnim = {
      start: Date.now(),
      sy: info ? info.sy : null,
    };
    // 动画播完门才消失，期间门仍然实心（人物站在门前，不会踩进门格）
    this.doorTimer = setTimeout(() => {
      this.doorTimer = null;
      this.doorAnim = null;
      this.$event.emit("removeBlock", this.key);
    }, DOOR_FRAME_COUNT * DOOR_FRAME_MS);
  },

  // 撞门时的钥匙判定：有钥匙就开门（播动画），没钥匙弹提示。
  // 返回 true = 事件已受理（门会打开），false = 拒绝（没有钥匙）。
  tryOpenDoor() {
    const { name } = this.data;
    const key = name.slice(0, -4) + "Key";
    if (this.doorAnim) {
      // 开门动画进行中：不再重复扣钥匙，也不重复触发
      return false;
    }
    if (this.$state.save.items[key]) {
      this.$state.save.items[key]--;
      this.$sound.play("se", "door.mp3");
      this.openDoor();
      return true;
    }
    const i18n = ["黄色钥匙", "红色钥匙", "蓝色钥匙"];
    this.$event.emit("message", `你没有${i18n[KEY_DOORS.indexOf(name)]}`);
    return false;
  },

  onZhuangji() {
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
      if (type === "normal" || type === "special") {
        this.event = [
          {
            type: "message",
            data: `获得${item.name}`,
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
            type: "removeBlock",
            data: this.key,
          },
        ];
        this.runEvent();
        this.$sound.play("se", "item.mp3");
      }
      return true;
    } else if (type === "terrains") {
      // 黄/红/蓝门：撞门时先判钥匙。有钥匙就扣钥匙 + 播开门动画（门在动画
      // 播完后才消失，期间门仍然实心）；没钥匙弹提示，人物停在门前。
      if (KEY_DOORS.includes(name)) {
        return this.tryOpenDoor();
      }
    }
    return true;
  },

  onClick(e) {
    // 阻止冒泡到 Floor.onClickx 造成重复寻路
    e.cancelBubble = true;
    // 先走到图块所在格，落格后再触发事件（Floor.updateTween）
    const floor = this.$state.floorRef;
    if (floor && floor.interactBlock) {
      floor.interactBlock(this.props.x, this.props.y);
    } else {
      // 兜底：拿不到 Floor 时保持旧行为，直接触发
      this.onZhuangji();
    }
    return true;
  },

  render() {
    if (!this.value || this.$state.save.mapsDestroyTerrains?.[this.key]) {
      return null
    }
    const { x, y } = this.props;
    const size = { height: 1, width: 1 };
    const failedMonster = this.data?.image === "enemys" && isBattleFailed(this.$state, this.key);
    // 开门动画中：改画 animates 图集的门帧（列 0→3，门逐渐收窄变透明）。
    // 动画结束后 doorAnim 置空，门由 removeBlock 从地图上摘掉。
    let image = this.data.image;
    let sx = this.spriteFrames ? this.spriteFrames() : 0;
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
    return (
      <view
        position={{ x, y }}
        style={{ width: 1, height: 1, x, y }}
        onClick={this.onClick}
      >
        {/* 直接按 sposition.sx 抽帧：Animate 组件写的是 style.sx，而引擎只读
            sposition.sx，所以它即使启用也不会动；这里用实例内 loop 驱动帧号。 */}
        <view
          size={size}
          image={image}
          sposition={{ sx, sy }}
          // 战败过的怪物灰显，提示玩家它已不可再攻击
          style={{ globalAlpha: failedMonster ? 0.45 : 1 }}
        ></view>

        {this.enemy}
      </view>
    );
  },
};
