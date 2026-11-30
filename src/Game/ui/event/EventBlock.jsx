import Animate from "@/components/Base/Animate";

function transform(value, $loader) {
  const mapInfo = $loader.getResource("mapping")[value];
  const { type, name } = mapInfo;
  const spritesInfo = $loader.getResource("sprites")[type][name];

  const typeToMaxTick = {
    animates: 4,
    terrains: 1,
    items: 1,
    npcs: 2,
    enemy: 2,
  };
  const maxTick = typeToMaxTick[type];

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
    this.key = String([this.$state.mapId, this.props.x, this.props.y]);
    if (this.value) {
      this.data = transform(this.props.value, this.$loader);
      this.event = this.props.event || this.props.events;
    } else {
      this.event = this.props.event || this.props.events;
    }
    this.$event.emit("registerBlock", { key: this.key, block: this });
  },

  onDestroy() {
    this.$event.emit("unregisterBlock", this.key);
  },

  // 执行事件链。list/i 为局部游标，不改写 this.event：
  // 原实现把 if 分支直接赋给 this.event，导致分支执行完就丢失后续事件，
  // 且再次触发时永远重放同一分支（仙子的多段条件对话因此错乱）。
  runEvent(i = 0, list = this.event, done = null) {
    const e = list && list[i];
    if (!e) {
      done && done();
      return;
    }
    const { data, type, condition, yes, no } = e;
    const next = () => this.runEvent(i + 1, list, done);
    if (type === "if") {
      const branch = this.$event.emit("checkSaveByStr", condition) ? yes : no;
      if (Array.isArray(branch) && branch.length) {
        this.runEvent(0, branch, next);
      } else {
        next();
      }
    } else if (type === "battle") {
      // 战斗是异步的：战斗面板关闭后才会执行回调，继续后续事件
      this.$event.emit("battle", data, next);
    } else if (type === "removeSelf" || type === "removeBlock") {
      // DSL 的 removeBlock/removeSelf 可带 [x,y] 坐标（如 MT2 战士清门、MT4 小偷修路）；
      // 无 data 时才是移除自身。原实现无条件 emit this.key，忽略 data。
      this.$event.emit("removeBlock", data || this.key, next);
    } else if (type === "talk") {
      // 对话是异步的：全部翻页读完后再继续事件链
      this.$event.emit("talk", data, next);
    } else if (type === "playSound") {
      // 音效事件把文件名放在 name 字段，传整个事件对象让 handler 取用
      this.$event.emit("playSound", e);
      next();
    } else {
      this.$event.emit(type, data);
      next();
    }
  },

  onZhuangji() {
    if (!this.data) {
      return;
    }
    const { type, enemy, name } = this.data;
    if (this.event) {
      this.runEvent();
      return;
    }

    if (type === "enemys") {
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
      this.runEvent();
    } else if (type === "items") {
      // 道具定义放在图集数据里；save.items 只记录持有数量
      const item = this.$loader.getResource("sprites").items[name];
      if (!item) {
        return;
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
        this.event = [
          {
            type: "setSaveByStr",
            data: property,
          },
          {
            type: "removeBlock",
            data: this.key,
          },
        ];
        // "propertyNames": {
        //   "hero": "勇士",
        //   "lv": "等级",
        //   "money": "金币",
        //   "hp": "生命",
        //   "atk": "攻击",
        //   "def": "防御",
        //   "exp": "经验"
        // }
        // const propertyNames = this.$state.config.propertyNames
        // const [name, property] = item.property;
        // let msg = `获得${item.name}`;
        // property.forEach((property) => {
        //   const [key, value] = property;
        //   let propertyName = key;
        //   if (name === "hero") {
        //     propertyName = propertyNames[key];
        //   } else if (name === "items") {
        //     propertyName = this.$state.items[key].name;
        //   } else if (key === "money") {
        //     propertyName = "金币";
        //   }
        //   msg += ` ${propertyName}${value > 0 ? "+" : "-"}${value}`;
        //   this.$event.emit('message', msg);
        // });
        this.runEvent();

        this.$sound.play("se", "item.mp3");
      }
      return true;
    } else if (type === "terrains") {
      const terrains = ["yellowDoor", "redDoor", "blueDoor"];
      if (terrains.includes(name)) {
        const key = name.slice(0, -4) + "Key";
        if (this.$state.save.items[key]) {
          this.$state.save.items[key]--;
          this.$event.emit("removeBlock", this.key);
          this.$sound.play("se", "door.mp3");
          return true;
        }
        const i18n = ["黄色钥匙", "红色钥匙", "蓝色钥匙"];

        this.$event.emit("message", `你没有${i18n[terrains.indexOf(name)]}`);
      }
    }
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
    return (
      <view
        position={{ x, y }}
        style={{ width: 1, height: 1, x, y }}
        onClick={this.onClick}
      >
        {/* <Animate {...this.data}></Animate> */}
        <view
          size={size}
          image={this.data.image}
          sposition={{ sy: this.data.sy }}
        ></view>

        {this.enemy}
      </view>
    );
  },
};
