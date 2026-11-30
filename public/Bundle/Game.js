var FPS = {
  onCreate() {
    this.attr = {
      style: {
        textAlign: 'right',
        textBaseline: 'top'
      },
      position: {
        x: this.$config.screen.width
      },
      text: ''
    };
  },
  getFps() {
    const timeStamp = performance.now();
    if (this.timeStamp) {
      this.attr.text = (1000 / (timeStamp - this.timeStamp)).toFixed() + 'fps';
    }
    this.timeStamp = timeStamp;
  },
  render() {
    this.getFps();
    return this.$createElement("view", this.attr);
  }
};

function calcLength(str) {
  let len = 0;
  for (let i = 0; i < str.length; i++) {
    if (str.charCodeAt(i) > 127) {
      len += 2;
    } else {
      len += 1;
    }
  }
  return len;
}

var Msg = {
  onMessage(data) {
    const {
      width,
      pixelRatio
    } = this.$config.screen;
    data = data + "";
    const length = calcLength(data);
    const fontSize = 16;
    const fontWidth = fontSize / 2 * (length + 1) / pixelRatio;
    const msg = {
      message: data,
      tick: 60,
      messageStyle: {
        position: {
          x: width / 2
        },
        size: {
          width: fontWidth
        },
        border: {
          width: 2,
          color: "white"
        }
      }
    };
    this.messages.unshift(msg);
  },
  onCreate() {
    this.messages = [];
    this.$event.on("message", this.onMessage);
  },
  onDestroy() {
    this.$event.off("message", this.onMessage);
  },
  calc() {
    this.messages = this.messages.filter(config => {
      config.tick--;
      return config.tick > 0;
    });
  },
  render() {
    this.calc();
    return this.messages.map((config, index) => {
      const {
        message,
        messageStyle,
        tick
      } = config;
      const style = {
        globalAlpha: tick / 60
      };
      return this.$createElement("view", {
        style: style,
        align: "center",
        text: message,
        position: messageStyle.position,
        size: {
          height: 1,
          width: 5
        },
        bgColor: "rgba(0,0,0,.7)"
      });
    });
  }
};

const thinWhiteBorder = {
  width: 1,
  color: "white"
};
const mediumWhiteBorder = {
  width: 2,
  color: "white"
};

const font25 = "25px 楷体";

// 人物对话：收到 talk 事件后逐句显示，点击翻页，读完后继续事件链。
// 注意事件总线回调签名是 (data, mixin, next)，不是 ($state, data, next)。
var Talk = {
  onCreate() {
    this.talks = null;
    this.index = 0;
    this.next = null;
    this.onTalk = this.onTalk.bind(this);
    this.onClick = this.onClick.bind(this);
    this.$event.on("talk", this.onTalk);
  },
  onDestroy() {
    this.$event.off("talk", this.onTalk);
  },
  onTalk(data, mixin, next) {
    const list = Array.isArray(data) ? data : [data];
    this.talks = list;
    this.index = 0;
    this.next = typeof next === "function" ? next : null;
  },
  onClick() {
    if (!this.talks) {
      return true;
    }
    this.index++;
    if (this.index >= this.talks.length) {
      const next = this.next;
      this.talks = null;
      this.index = 0;
      this.next = null;
      next && next();
    }
    return true;
  },
  render() {
    if (!this.talks || !this.talks.length) {
      return null;
    }
    const {
      width,
      height
    } = this.$config.screen;
    const boxWidth = width - 2;
    const boxHeight = 4;
    const text = this.talks[this.index] || "";
    // Canvas 不自动折行，按显式 \n 拆行
    const lines = String(text).split("\n");
    return this.$createElement("view", {
      position: {
        x: 1,
        y: height - boxHeight - 1
      },
      size: {
        width: boxWidth,
        height: boxHeight
      },
      bgColor: "rgba(0,0,0,0.85)",
      border: mediumWhiteBorder,
      style: {
        font: font25
      },
      onClick: this.onClick
    }, lines.map((line, i) => this.$createElement("view", {
      key: i,
      text: line,
      position: {
        x: 0.4,
        y: 0.4 + i * 1.1
      },
      size: {
        width: boxWidth - 0.8,
        height: 1
      },
      style: {
        font: font25,
        textAlign: "left"
      }
    })), this.$createElement("view", {
      text: this.index < this.talks.length - 1 ? "▼" : "▼ 完成",
      position: {
        x: boxWidth - 2,
        y: boxHeight - 1
      },
      size: {
        width: 1.6,
        height: 1
      },
      style: {
        font: font25,
        textAlign: "right"
      }
    }));
  }
};

var Progress = {
  onCreate() {
    const {
      $config
    } = this;
    const y = 9;
    const width = 7;
    const height = 0.2;
    this.progressBar = {
      align: "center",
      position: {
        x: $config.screen.width / 2,
        y
      },
      size: {
        width,
        height
      },
      bgColor: "#fff"
    };
    this.progress = {
      size: {
        height
      },
      bgColor: "#666"
    };
  },
  getProgressOn() {
    const {
      $loader
    } = this;
    const rate = $loader.loaded / $loader.total;
    this.progress.size.width = this.progressBar.size.width * rate;
  },
  render() {
    this.getProgressOn();
    const {
      progressBar,
      progress
    } = this;
    return this.$createElement("view", progressBar, this.$createElement("view", progress));
  }
};

var Loading = {
  onCreate() {
    this.textProps = {
      position: {
        x: this.$config.screen.width / 2,
        y: 4
      },
      text: "Loading",
      style: {
        font: "128px 楷体"
      }
    };
  },
  render() {
    return this.$createElement("view", null, this.$createElement("view", this.textProps), this.$createElement(Progress, null));
  }
};

var Select = {
  onCreate() {
    const {
      activeIndex = 0
    } = this.props;
    this.activeIndex = activeIndex;
    this.optionSize = this.props.optionSize || {};
    this.optionSize.width = this.optionSize.width || this.props?.style?.width;
    this.optionSize.height = this.optionSize.height || 1;
  },
  onChange() {
    this.props.onChange?.(this.props.options[this.activeIndex], this.activeIndex);
  },
  onConfirm() {
    const option = this.props.options[this.activeIndex];
    if (option) {
      this.props.onConfirm?.(this.props.options[this.activeIndex], this.activeIndex);
    }
  },
  onClick({
    props
  }) {
    debugger;
    this.activeIndex = props.index;
    this.onConfirm();
  },
  onMouseMove({
    props
  }) {
    this.activeIndex = props.index;
    this.onChange();
  },
  render() {
    const selects = this.props.options.map(({
      text
    }, y) => {
      const select = this.$createElement("view", {
        text: text,
        position: {
          x: 0,
          y: y * 1.2
        },
        size: {
          height: 1,
          width: 3
        },
        border: {
          width: 3,
          height: 5
        },
        index: y
        // bgColor={`rgba(244,244,31,.5)`}
        ,
        onClick: this.onClick
      });
      return select;
    });
    return this.$createElement("view", this.props, selects);
  }
};

var Title = {
  onCreate() {
    this.textProps = {
      position: {
        x: this.$config.screen.width / 2,
        y: 4
      },
      text: this.$config.title,
      style: {
        font: "128px 楷体"
      },
      bgColor: "red"
    };
    this.style = {
      font: "24px 楷体"
    };
    this.position = {
      x: this.$config.screen.width / 2,
      y: 8
    };
    this.options = [{
      text: "开始",
      event: "startGame"
    }, {
      text: "继续",
      event: "loadGame"
    }];
    {
      this.$event.emit("loadGame");
    }
  },
  onConfirm({
    event
  }) {
    if (event) {
      this.$event.emit(event);
    }
  },
  render() {
    return this.$createElement("view", null, this.$createElement("view", this.textProps), this.$createElement(Select, {
      style: this.style,
      position: this.position,
      size: {
        height: 5,
        width: 3
      },
      align: "center",
      options: this.options,
      onConfirm: this.onConfirm
    }));
  }
};

function _extends() {
  return _extends = Object.assign ? Object.assign.bind() : function (n) {
    for (var e = 1; e < arguments.length; e++) {
      var t = arguments[e];
      for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]);
    }
    return n;
  }, _extends.apply(null, arguments);
}

var ScrollText = {
  onCreate() {
    const {
      text
    } = this.$state.map;
    this.textArr = text.split("\n");
    const screenWidth = this.$config.screen.width;
    const screenHeight = this.$config.screen.height;
    this.scrollSpeed = 1 / 16;
    this.scrollSpeed = 1;
    this.lineHeight = 1.5;
    const continueMessageFontSize = 64;
    this.scrollText = {
      position: {
        x: 1,
        y: 13
      },
      style: {
        font: "24px 楷体",
        textAlign: "left",
        textBaseline: "top"
      }
    };
    this.continueMessage = {
      align: "center",
      verticalAlign: "middle",
      style: {
        font: `${continueMessageFontSize}px 楷体`
      },
      // 命中判定按 size 的宽高计算；原来注释掉导致宽高为 0，
      // 「点击继续」永远无法命中，通关/序章卡死。给足按钮尺寸。
      size: {
        width: 8,
        height: 2
      },
      position: {
        x: screenWidth / 2,
        y: screenHeight / 2
      },
      bgColor: "red"
      // border: { width: 3 }
    };
    this.max = this.textArr.length * this.lineHeight;
    // this.onClick()
  },
  onDestroy() {},
  onClick() {
    this.$event.emit('startGame');
    // if (this.$state.map.events) {
    //   this.$state.map.events.forEach((event) => {
    //     const { type, data } = event;
    //     this.$event.emit(type, data);
    //   });
    // }
  },
  renderContinue() {
    return this.$createElement("view", _extends({}, this.continueMessage, {
      onClick: this.onClick,
      text: "\u70B9\u51FB\u7EE7\u7EED"
    }));
  },
  renderScrollText() {
    const {
      lineHeight
    } = this;
    return this.$createElement("view", this.scrollText, this.textArr.map((text, index) => this.$createElement("view", {
      position: {
        y: index * lineHeight
      },
      text: text
    })));
  },
  render() {
    const scrollTextStyle = this.scrollText.position;
    if (scrollTextStyle.y + this.max > 0) {
      scrollTextStyle.y -= this.scrollSpeed;
    } else {
      this.ready = true;
    }
    return this.ready ? this.renderContinue() : this.renderScrollText();
  }
};

var Movie = {
  render() {}
};

var StatusBar = {
  onCreate() {
    this.wrapProps = {
      position: {
        x: 1,
        y: 1
      },
      style: {
        font: "24px 楷体"
      }
    };
  },
  onClick({
    props
  }) {
    const {
      event,
      data
    } = props;
    if (event) {
      this.$event.emit(event, data);
    }
  },
  render() {
    const {
      wrapProps,
      $state
    } = this;
    const {
      save
    } = $state;
    const rowProperty = [{
      text: save.hero.lv,
      sposition: {
        sy: 2
      },
      event: "message",
      data: "属性"
    }, {
      text: save.hero.hp,
      sposition: {
        sy: 3
      },
      event: "message",
      data: "属性"
    }, {
      text: save.hero.atk,
      sposition: {
        sy: 4
      },
      event: "message",
      data: "属性"
    }, {
      text: save.hero.def,
      sposition: {
        sy: 5
      },
      event: "message",
      data: "属性"
    }, {
      text: save.hero.exp,
      sposition: {
        sy: 6
      },
      event: "message",
      data: "属性"
    }, {
      text: save.money,
      sposition: {
        sy: 7
      },
      event: "message",
      data: "属性"
    }, {
      text: save.items.yellowKey,
      sposition: {
        sy: 8
      },
      event: "message",
      data: "属性"
    }, {
      text: save.items.blueKey,
      sposition: {
        sy: 9
      },
      event: "message",
      data: "属性"
    }, {
      text: save.items.redKey,
      sposition: {
        sy: 10
      },
      event: "message",
      data: "属性"
    }];
    const size = {
      width: 1,
      height: 1
    };
    return this.$createElement("view", wrapProps, rowProperty.map(({
      sposition,
      text,
      event,
      data
    }, index) => {
      return this.$createElement("view", {
        position: {
          y: index * 1.2 + 0.2
        },
        size: {
          width: 4
        },
        event: event,
        data: data,
        onClick: this.onClick
      }, this.$createElement("view", {
        image: "icons",
        size: size,
        sposition: sposition
      }), this.$createElement("view", {
        position: {
          x: 1.5
        },
        size: {
          height: 1,
          width: 2.5
        },
        bgColor: "rgba(0,0,0,.5)",
        text: text
      }));
    }));
  }
};

var OperationBar = {
  onCreate() {
    this.wrapProps = {
      position: {
        x: 18,
        y: 1
      },
      style: {
        font: "24px 楷体"
      },
      onClick: function () {
        console.log(this);
      }
    };
  },
  onClick({
    props
  }) {
    const {
      event,
      data
    } = props;
    if (event) {
      this.$event.emit(event, data);
    }
  },
  render() {
    const {
      mapId
    } = this.$state;
    const map = this.$loader.getResource("maps")[mapId];
    const rowProperty = [{
      text: this.$config.title,
      sposition: {
        sy: 0
      },
      event: "message",
      data: "啦啦啦"
    }, {
      text: map.name,
      sposition: {
        sy: 1
      },
      event: "message",
      data: "啦啦啦"
    }, {
      text: "怪物",
      sposition: {
        sy: 11
      },
      event: "toggleShowEnemyInfo"
    }, {
      text: "罗盘",
      sposition: {
        sy: 12
      },
      event: "toggleShowCompass"
    }, {
      text: "商店",
      sposition: {
        sy: 13
      },
      event: "toggleShowShopList"
    }, {
      text: "统计",
      sposition: {
        sy: 17
      },
      event: "toggleStaticList"
    }, {
      text: "读档",
      sposition: {
        sy: 15
      },
      event: "loadGame"
    }, {
      text: "存档",
      sposition: {
        sy: 14
      },
      event: "saveGame"
    }, {
      text: "设置",
      sposition: {
        sy: 16
      },
      event: "toggleShowConfig"
    }];
    const size = {
      width: 1,
      height: 1
    };
    return this.$createElement("view", this.wrapProps, rowProperty.map(({
      sposition,
      text,
      event,
      data
    }, index) => {
      return this.$createElement("view", {
        position: {
          y: index * 1.2 + 0.2
        },
        size: {
          width: 4
        },
        event: event,
        data: data,
        onClick: this.onClick
      }, this.$createElement("icon", {
        image: "icons",
        size: size,
        sposition: sposition
      }), this.$createElement("text", {
        position: {
          x: 1.5
        },
        size: {
          height: 1,
          width: 2.5
        }
        // text={text}
        ,
        bgColor: "rgba(0,0,0,.5)"
      }, text));
    }));
  }
};

var BlueWall = {
  render() {
    return this.$createElement("view", null, this.$createElement("view", {
      size: {
        width: this.$config.screen.width,
        height: 1
      },
      bgImage: "Background/blueWall.png"
    }), this.$createElement("view", {
      position: {
        y: this.$config.screen.height - 1
      },
      size: {
        width: this.$config.screen.width,
        height: 1
      },
      bgImage: "Background/blueWall.png"
    }), this.$createElement("view", {
      position: {
        y: 1
      },
      size: {
        width: 1,
        height: 13
      },
      bgImage: "Background/blueWall.png"
    }), this.$createElement("view", {
      position: {
        x: this.$config.screen.width - 1,
        y: 1
      },
      size: {
        width: 1,
        height: 13
      },
      bgImage: "Background/blueWall.png"
    }));
  }
};

function transform(value, $loader) {
  const mapInfo = $loader.getResource("mapping")[value];
  const {
    type,
    name
  } = mapInfo;
  const spritesInfo = $loader.getResource("sprites")[type][name];
  const typeToMaxTick = {
    animates: 4,
    terrains: 1,
    items: 1,
    npcs: 2,
    enemy: 2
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
    maxTick
  };
  return data;
}
var EventBlock = {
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
    this.$event.emit("registerBlock", {
      key: this.key,
      block: this
    });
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
    const {
      data,
      type,
      condition,
      yes,
      no
    } = e;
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
    const {
      type,
      enemy,
      name
    } = this.data;
    if (this.event) {
      this.runEvent();
      return;
    }
    if (type === "enemys") {
      this.event = [{
        type: "battle",
        data: this.data
      }, {
        type: "removeBlock",
        data: this.key
      }];
      this.runEvent();
    } else if (type === "items") {
      // 道具定义放在图集数据里；save.items 只记录持有数量
      const item = this.$loader.getResource("sprites").items[name];
      if (!item) {
        return;
      }
      const {
        type,
        property
      } = item;
      if (type === "normal" || type === "special") {
        this.event = [{
          type: "message",
          data: `获得${item.name}`
        }, {
          type: "getItem",
          data: name
        }, {
          type: "removeBlock",
          data: this.key
        }];
        this.runEvent();
      } else if (type === "update") {
        this.event = [{
          type: "setSaveByStr",
          data: property
        }, {
          type: "removeBlock",
          data: this.key
        }];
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
      return null;
    }
    const {
      x,
      y
    } = this.props;
    const size = {
      height: 1,
      width: 1
    };
    return this.$createElement("view", {
      position: {
        x,
        y
      },
      style: {
        width: 1,
        height: 1,
        x,
        y
      },
      onClick: this.onClick
    }, this.$createElement("view", {
      size: size,
      image: this.data.image,
      sposition: {
        sy: this.data.sy
      }
    }), this.enemy);
  }
};

const findPath = (start, dist, mapJSON) => {
  const {
    map,
    height,
    width
  } = mapJSON;
  const arrivedMap = new Map();
  const path = [];
  if (start.x === dist.x && start.y === dist.y) {
    return [];
  }
  function checkStep(step) {
    const {
      x,
      y
    } = step;
    if (x === dist.x && y === dist.y) {
      while (step.start) {
        path.push(step);
        step = step.start;
      }
      return false;
    }
    if (x < 0 || y < 0 || x >= width || y >= height || map[y][x] || arrivedMap.has([x, y] + '') || x === start.x && y === start.y) {
      return false;
    }
    arrivedMap.set([x, y] + '', 1);
    return true;
  }
  function getNextSteps(start) {
    const {
      x,
      y
    } = start;
    const arr = [{
      x: x - 1,
      y,
      sy: 1,
      rad: Math.PI,
      dir: 'left'
    }, {
      x: x + 1,
      y,
      sy: 2,
      rad: 0,
      dir: 'right'
    }, {
      x,
      y: y + 1,
      sy: 0,
      rad: Math.PI * 0.5,
      dir: 'bottom'
    }, {
      x,
      y: y - 1,
      sy: 3,
      rad: Math.PI * 1.5,
      dir: 'top'
    }].map(v => {
      v.start = start;
      return v;
    }).filter(checkStep);
    return arr;
  }
  const find = (starts, depth) => {
    if (depth === 0) {
      return;
    }
    if (starts.length === 0) {
      return;
    }
    const next = [];
    for (const start of starts) {
      const t = getNextSteps(start);
      if (path.length) {
        return;
      }
      next.push(...t);
    }
    find(next, depth - 1);
    return next;
  };
  find([start], Infinity);
  return path.map(v => {
    delete v.start;
    return v;
  });
};

var Hero = {
  onCreate() {
    this.moving = false;
    this.$event.on("setPath", ($state, data) => {
      this.setPath(data);
    });
  },
  setPath({
    dist,
    map
  }) {
    this.map = map;
    this.dist = dist;
    this.needFind = true;
  },
  runSteps() {
    if (this.current) {
      this.runOneStep();
      return;
    }
    const map = this.props.map;
    if (this.needFind) {
      const {
        x,
        y
      } = this.dist;
      this.path = findPath(this.$state.save.position, {
        x,
        y
      }, this.map);
      this.needFind = false;
    }
    if (this.path && this.path.length) {
      const path = this.path.pop();
      const {
        x,
        y,
        sy
      } = path;
      if (map[y][x]) {
        // this.props.terrains[y][x].$context.onZhuangji(this);
        this.$state.save.position.sy = sy;
      } else {
        this.current = path;
        this.loop = this.createLoop(1 / 4, 1 + 1 / 4, 1, 1 / 4);
        this.runOneStep();
        // this.$state.save.position.x = x;
        // this.$state.save.position.y = y;
        this.$state.save.position.sy = sy;
      }
    }
  },
  runOneStep() {
    // const a = this.loop();
    // this.$state.save.position.x += (1 / 4) * Math.cos(this.current.rad);
    // this.$state.save.position.y += (1 / 4) * Math.sin(this.current.rad);
    // if (a === 1) {
    //   this.current = null;
    // }
    // if (this.isWalking) {
    //   if (this.count === 20) {
    //     this.count = 0;
    //     this.step++;
    //     this.$state.save.position.x += 1 / 8;
    //     console.log(this.$state.save.position);
    //     if (this.step === this.stepMax) {
    //       this.isWalking = false;
    //     }
    //   } else {
    //     this.count++;
    //   }
    // }
  },
  onKeyDown(e) {
    console.log(e);
    // e.st
  },
  onClick(e) {
    e.stopPropagation();
    this.step = 1;
    this.stepMax = 8;
    this.count = 0;
    this.isWalking = true;
  },
  render() {
    this.runOneStep();
    const {
      heroView,
      heroFrame = 0,
      save
    } = this.$state;
    const sy = save.position.sy || 0;
    return this.$createElement("view", {
      image: "Characters/hero.png",
      position: heroView || save.position,
      sposition: {
        sx: heroFrame,
        sy
      },
      size: {
        width: 1,
        height: 1
      }
    });
  }
};

// 每格行走补间时长（毫秒）。逻辑坐标 save.position 始终是整数格，
// heroView 是渲染用的浮点坐标，补间期间两者分离，避免碰撞/存档读到半个格子。
const STEP_MS = 140;
var Floor = {
  name: "Floor",
  onCreate() {
    this.position = {
      x: 5,
      y: 0
    };
    this.mapContainerProps = {
      position: this.position,
      size: {
        width: 13,
        height: 13
      }
    };
    const {
      mapId
    } = this.$state;
    this.mapJSON = this.$loader.getResource("maps")[mapId];
    this.mapsDestroyTerrains = this.$state.save.mapsDestroyTerrains || (this.$state.save.mapsDestroyTerrains = {});
    this.mapsDestroyEvents = this.$state.save.mapsDestroyEvents || (this.$state.save.mapsDestroyEvents = {});
    this.mapTerrainsData = this.getMapTerrainsDataX();
    this.mapEventsData = this.getMapEventsDataX();

    // 换层后同步渲染坐标，清掉上一层的行走状态
    const pos = this.$state.save.position;
    this.$state.heroView = {
      x: pos.x,
      y: pos.y
    };
    this.$state.heroFrame = 0;
    this.tween = null;
    this.path = [];
    this.pendingInteract = null;

    // 图块点击通过 floorRef 交回本层统一寻路（先走过去，再触发事件）
    this.$state.floorRef = this;
  },
  onDestroy() {
    if (this.$state.floorRef === this) {
      this.$state.floorRef = null;
    }
  },
  // 屏幕提示，带节流避免摇杆持续撞墙时刷屏
  tip(msg) {
    const now = Date.now();
    if (now - (this.lastTipTime || 0) < 800) {
      return;
    }
    this.lastTipTime = now;
    this.$event.emit("message", msg);
  },
  getKey(mapId, x, y) {
    return String([mapId, x, y]);
  },
  destoryTerrains({
    props
  }) {
    const {
      position
    } = props;
    const {
      mapId
    } = this.$state;
    const {
      x,
      y
    } = position;
    const key = this.getKey(mapId, x, y);
    this.mapsDestroyTerrains[key] = true;
    this.mapTerrainsData[y][x] = null;
  },
  getMapTerrainsDataX() {
    const {
      mapId
    } = this.$state;
    return this.mapJSON.mapTerrains.map((row, y) => {
      return row.map((mapIndexValue, x) => {
        if (mapIndexValue === 0) {
          return null;
        }
        const key = this.getKey(mapId, x, y);
        if (this.mapsDestroyTerrains[key]) {
          return null;
        }
        return mapIndexValue;
      });
    });
  },
  getMapEventsDataX() {
    const {
      mapId
    } = this.$state;
    return this.mapJSON.mapEvents.filter(item => !this.mapsDestroyTerrains[this.getKey(mapId, item.x, item.y)]).slice();
  },
  // 弹窗打开时暂停一切移动
  modalOpen() {
    const s = this.$state;
    return !!(s.showBattle || s.showShopList || s.shopId || s.showCompass || s.showEnemyInfo || s.showConfig || s.showStatistics);
  },
  // 寻路到目标格。findPath 把非空 map[y][x] 当障碍，终点格单独放行；
  // 门/怪物/道具虽然占据格子，作为终点时仍可走到它上面完成交互。
  findPathTo(tx, ty) {
    const pos = this.$state.save.position;
    if (tx === pos.x && ty === pos.y) {
      return [];
    }
    // mapTerrainsData 是 onCreate 时的快照，门/怪物被移除后只写了
    // save.mapsDestroyTerrains，快照里该格仍是非零障碍——视觉上图块已消失，
    // BFS 却继续绕路甚至报 NO PATH。这里按移除记录实时把该格算作空地。
    const {
      mapId
    } = this.$state;
    const map = this.mapTerrainsData.map((row, y) => row.map((v, x) => v && !this.mapsDestroyTerrains[this.getKey(mapId, x, y)] ? v : null));
    return findPath({
      x: pos.x,
      y: pos.y
    }, {
      x: tx,
      y: ty
    }, {
      map,
      width: this.mapJSON.width,
      height: this.mapJSON.height
    }) || [];
  },
  // 点击空地：寻路后一格格走过去，不再瞬移到鼠标位置
  onClickx(e) {
    if (this.tween || this.modalOpen()) {
      return;
    }
    const tx = e.gameX - this.position.x;
    const ty = e.gameY - this.position.y;
    if (tx < 0 || ty < 0 || tx >= this.mapJSON.width || ty >= this.mapJSON.height) {
      return;
    }
    const path = this.findPathTo(tx, ty);
    const pos = this.$state.save.position;
    if (!path.length && (tx !== pos.x || ty !== pos.y)) {
      this.tip("无法到达那里");
      return;
    }
    if (path.length) {
      this.path = path;
      this.pollPath();
    }
  },
  // 点击具体图块：先走到该格，落格后再触发事件（拾取/战斗/换层）
  // floorRef 由本层 onCreate 注入，换层后指向新层，不会串层。
  interactBlock(x, y) {
    if (this.tween || this.modalOpen()) {
      return;
    }
    const pos = this.$state.save.position;
    const path = this.findPathTo(x, y);
    if (!path.length) {
      // 站在目标格上：直接触发，无需移动
      if (pos.x === x && pos.y === y) {
        const block = (this.$state.blockRegistry || {})[this.getKey(this.$state.mapId, x, y)];
        if (block && block.onZhuangji) {
          block.onZhuangji();
        }
        return;
      }
      this.tip("无法到达那里");
      return;
    }
    // 记录落格后要触发的图块坐标；走到终点时由 updateTween 调用
    this.pendingInteract = {
      x,
      y
    };
    this.path = path;
    this.pollPath();
  },
  // 推进补间：完成时把逻辑坐标落到整格，渲染坐标同步到位
  updateTween() {
    if (!this.tween) {
      return;
    }
    const {
      fromX,
      fromY,
      toX,
      toY,
      start
    } = this.tween;
    let p = (Date.now() - start) / STEP_MS;
    const view = this.$state.heroView;
    if (p >= 1) {
      p = 1;
      this.tween = null;
      const pos = this.$state.save.position;
      pos.x = toX;
      pos.y = toY;
      // 渲染坐标精确落格，保证事件触发瞬间主角视觉也在目标格
      view.x = toX;
      view.y = toY;
      this.$state.heroFrame = 0;
      // 先移动到位，再触发图块事件
      const pending = this.pendingInteract;
      if (pending && pending.x === toX && pending.y === toY) {
        this.pendingInteract = null;
        const block = (this.$state.blockRegistry || {})[this.getKey(this.$state.mapId, toX, toY)];
        if (block && block.onZhuangji) {
          block.onZhuangji();
        }
      }
      return;
    }
    view.x = fromX + (toX - fromX) * p;
    view.y = fromY + (toY - fromY) * p;
    // 4 列是走路动画帧，按补间进度切列
    this.$state.heroFrame = Math.min(3, Math.floor(p * 4));
  },
  // 摇杆输入换算：竖屏 canvas 被 rotateZ(90deg)，屏幕方向要转成游戏方向
  stepByJoy(dir) {
    let gx = dir.dx;
    let gy = dir.dy;
    const canvas = this.$render && this.$render.canvas;
    if (canvas) {
      const rect = canvas.getBoundingClientRect();
      if (rect.height > rect.width) {
        gx = dir.dy;
        gy = -dir.dx;
      }
    }
    if (gx && gy) {
      if (Math.abs(gx) >= Math.abs(gy)) {
        gy = 0;
      } else {
        gx = 0;
      }
    }
    this.tryMove(Math.sign(gx), Math.sign(gy));
  },
  startStep(pos, tx, ty) {
    this.tween = {
      fromX: pos.x,
      fromY: pos.y,
      toX: tx,
      toY: ty,
      start: Date.now()
    };
    this.playStep();
    return true;
  },
  // 走一格：先补间走到目标格，落格后再触发事件。
  // 空地直接走；墙/无钥匙门不可进入并弹 tips；道具/敌人/楼梯/NPC 走上去再触发。
  tryMove(dx, dy) {
    if (this.tween) {
      return false;
    }
    // 永远只走一格，杜绝异常大跳（点击寻路的 step 本就是单格）
    dx = Math.sign(dx);
    dy = Math.sign(dy);
    const {
      save
    } = this.$state;
    const pos = save.position;
    if (dx < 0) {
      pos.sy = 1;
    } else if (dx > 0) {
      pos.sy = 2;
    } else if (dy > 0) {
      pos.sy = 0;
    } else if (dy < 0) {
      pos.sy = 3;
    }
    if (!dx && !dy) {
      return false;
    }
    const map = this.mapJSON;
    const tx = pos.x + dx;
    const ty = pos.y + dy;
    if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) {
      this.tip("无法到达那里");
      return false;
    }
    const key = this.getKey(this.$state.mapId, tx, ty);
    const destroyed = save.mapsDestroyTerrains;
    const wasDestroyed = !!(destroyed && destroyed[key]);
    const block = (this.$state.blockRegistry || {})[key];
    if (!block || wasDestroyed) {
      // 空地：直接走过去
      this.pendingInteract = null;
      return this.startStep(pos, tx, ty);
    }
    const {
      type,
      name
    } = block.data || {};
    // 墙：不可进入，弹 tips
    if (type === "terrains" && /Wall$/.test(name || "")) {
      this.tip("前面是墙，无法通过");
      return false;
    }
    // 门：门前先判钥匙，开门成功才走上去（门事件当场触发，不延后到落格）
    if (type === "terrains" && /Door$/.test(name || "")) {
      block.onZhuangji();
      const nowDestroyed = !!(destroyed && destroyed[key]);
      if (!nowDestroyed) {
        return false; // 无钥匙，onZhuangji 已弹 tips
      }
      this.pendingInteract = null;
      return this.startStep(pos, tx, ty);
    }
    // 道具/敌人/楼梯/NPC：先走上去，落格后再触发事件
    this.pendingInteract = {
      x: tx,
      y: ty
    };
    return this.startStep(pos, tx, ty);
  },
  playStep() {
    try {
      this.$sound && this.$sound.play("se", "step.mp3");
    } catch (e) {
      // 音效缺失不影响移动
    }
  },
  pollJoy() {
    const $state = this.$state;
    const dir = $state.joyDir;
    if (!dir || !dir.dx && !dir.dy || !$state.mapId) {
      return;
    }
    // 手动接管时放弃点击寻路的剩余路径与待触发事件
    if (this.path.length) {
      this.path = [];
      this.pendingInteract = null;
    }
    if (this.tween || this.modalOpen()) {
      return;
    }
    const now = Date.now();
    if (now - (this.lastJoyStep || 0) < STEP_MS) {
      return;
    }
    this.lastJoyStep = now;
    this.stepByJoy(dir);
  },
  pollPath() {
    if (this.tween || !this.path.length || this.modalOpen()) {
      return;
    }
    // findPath 返回的是「目标 → 起点」逆序，pop 才是从主角旁边那格开始走
    const step = this.path.pop();
    const pos = this.$state.save.position;
    const ok = this.tryMove(step.x - pos.x, step.y - pos.y);
    if (!ok) {
      this.path = [];
    }
  },
  tick() {
    this.updateTween();
    this.pollJoy();
    this.pollPath();
  },
  onkeydown(e) {
    console.log(e);
  },
  render() {
    this.tick();
    return this.$createElement("view", _extends({}, this.mapContainerProps, {
      onClick: this.onClickx
    }), this.mapTerrainsData.map((row, y) => {
      return row.map((value, x) => {
        // key 必须含 mapId：diff 按 props.key 复用实例，换层时若只按 index
        // 复用，EventBlock.onCreate 不重跑，key/value 仍是上一层的，导致楼梯/图块失效
        return value ? this.$createElement(EventBlock, {
          key: this.getKey(this.$state.mapId, x, y),
          value: value,
          x: x,
          y: y
        }) : null;
      });
    }), this.mapEventsData.map(item => {
      return this.$createElement(EventBlock, _extends({
        key: this.getKey(this.$state.mapId, item.x, item.y)
      }, item));
    }), this.$createElement(Hero, null));
  }
};

var Window = {
  name: "window",
  onCreate() {
    this.wrapProps = {
      bgImage: "Background/ground.png",
      size: {
        width: this.$config.screen.width,
        height: this.$config.screen.height
      }
    };
  },
  render() {
    return this.$createElement("view", this.wrapProps, this.$createElement(BlueWall, null), this.$createElement(StatusBar, null), this.$createElement(OperationBar, null), this.$createElement(Floor, {
      key: this.$state.mapId
    }));
  }
};

var Modal = {
  onCreate() {
    const {
      width,
      height
    } = this.$config.screen;
    console.log(this.props);
    const props = this.props;
    this.wrapProps = {
      size: {
        width,
        height
      },
      bgColor: "rgba(0,0,0,0.4)",
      onClick(e) {
        // 遮罩吞掉点击，不透传到下层地图/操作栏；点遮罩关闭弹窗
        e.cancelBubble = true;
        (props.onClose || props.onClick)?.();
      }
    };
    this.closeButtonProps = {
      text: "X",
      size: {
        height: 1,
        width: 1
      },
      position: {
        x: 1,
        y: 1
      }
    };
  },
  render() {
    if (this.props.show) {
      return this.$createElement("view", this.wrapProps, this.$createElement("view", this.closeButtonProps), this.children);
    }
  }
};

var Column = {
  render() {
    let y = 0;
    const {
      render = [],
      ...others
    } = this.props;
    return this.$createElement("view", others, render.map(child => {
      if (!child) {
        return null;
      }
      const {
        height = 1
      } = {};
      const rowEle = this.$createElement("view", {
        position: {
          y
        }
      }, child);
      y += height;
      return rowEle;
    }));
  }
};

const toggleShowEnemyInfo = "toggleShowEnemyInfo";
const toggleShowCompass = "toggleShowCompass";
const toggleShowShopList = "toggleShowShopList";
const toggleStaticList = "toggleStaticList";
const toggleShowConfig = "toggleShowConfig";
var motaEvent = {
  [toggleShowEnemyInfo](data, {
    $state
  }) {
    $state.showEnemyInfo = !$state.showEnemyInfo;
  },
  [toggleShowCompass](data, {
    $state
  }) {
    $state.showCompass = !$state.showCompass;
  },
  [toggleStaticList](data, {
    $state
  }) {
    $state.showStatistics = !$state.showStatistics;
  },
  [toggleShowConfig](data, {
    $state
  }) {
    $state.showConfig = !$state.showConfig;
  },
  [toggleShowShopList](data, {
    $state
  }) {
    $state.showShopList = !$state.showShopList;
  }
};

function setStorage(key, value) {
  return localStorage.setItem(key, JSON.stringify(value));
}
function getStorage(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch (e) {
    return null;
  }
}

function convertPropertyStr(str) {
  const o = {};
  str.split('&').forEach(str => {
    const arr = str.split('.');
    if (arr.length === 1) {
      arr.unshift('');
    }
    if (arr.length === 3) {
      console.error(str);
    }
    const [context, propertyStr] = arr;
    o[context] = {};
    propertyStr.split(';').forEach(v => {
      const [key, value] = v.split(':');
      o[context][key] = Number(value) || 0;
    });
  });
  return o;
}

function saveGame$1(save) {
  return setStorage('game', save);
}
function loadGame$1() {
  return getStorage('game');
}
const setSave$1 = ($state, data, next) => {
  Object.entries(data).forEach(([context, keyValues]) => {
    const saveData = context ? $state.save[context] : $state.save;
    return Object.entries(keyValues).forEach(([key, value]) => {
      saveData[key] = (saveData[key] || 0) + value;
    });
  });
  next && next();
};
const checkSave$1 = ($state, data) => {
  return Object.entries(data).every(([context, keyValues]) => {
    const saveData = context ? $state.save[context] : $state.save;
    return Object.entries(keyValues).every(([key, value]) => {
      return (saveData[key] || 0) + value >= 0;
    });
  });
};
const setSaveByStr$1 = ($state, data, next) => {
  setSave$1($state, convertPropertyStr(data), next);
};
const checkSaveByStr$1 = ($state, data) => {
  return checkSave$1($state, convertPropertyStr(data));
};

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

const getMapId = data => typeof data === "string" ? data : data && (data.mapId || data.map);
const startGame = "startGame";
const endGame = "endGame";
const loadGame = "loadGame";
const saveGame = "saveGame";
const gotoMap = "gotoMap";
const gotoTitle = "gotoTitle";
const openShop = "openShop";
const closeShop = "closeShop";
const loadMap = "loadMap";
const setSave = "setSave";
const checkSave = "checkSave";
const setSaveByStr = "setSaveByStr";
const checkSaveByStr = "checkSaveByStr";
const removeBlock = "removeBlock";
const removeMapBlock = "removeMapBlock";
const battle = "battle";
const enemy = "enemy";
const closeBattle = "closeBattle";
var commonEvent = {
  [startGame](data, {
    $state,
    $config
  }) {
    $state.save = clone($config.save);
    this.emit("gotoMap", $state.save.mapId);
  },
  [endGame](data, {
    $state,
    $config
  }) {
    window.close();
  },
  [loadGame](data, {
    $state,
    $config
  }) {
    $state.save = Object.assign(clone($config.save), loadGame$1());
    this.emit("gotoMap", $state.save.mapId);
    this.emit("message", "到" + $state.save.mapId + "成功");
  },
  [saveGame](data, {
    $state
  }) {
    saveGame$1($state.save);
    this.emit("message", "存档成功");
  },
  [gotoMap](data, {
    $state,
    $loader,
    $sound
  }) {
    const mapId = getMapId(data);
    if (!mapId) {
      return;
    }
    // 换层先停掉上一层残留的 BGM/音效，避免新旧声音叠加。
    // 放在这里统一处理，而不是依赖各场景 onDestroy 里各自 pause：
    // Sound 的 canplay 回调异步触发，组件销毁时的 pause 可能被随后回调覆盖。
    $sound && $sound.stopAll();
    const position = data && typeof data === "object" && data.position;
    $state.mapId = null;
    return $loader.loadMap(mapId).then(map => {
      $state.map = map;
      // 同步存档层号：否则存档永远停留在初始 MT1，读档会回错层
      $state.save.mapId = mapId;
      // BGM 统一由换层入口管理：上面 stopAll 停掉旧声，这里播目标层的 BGM。
      // 不再由 Floor/ScrollText 各自播放，避免组件复用导致漏播或旧声复活。
      if (map && map.bgm && $sound) {
        $sound.play("bgm", map.bgm);
      }
      if (position) {
        Object.assign($state.save.position, position);
      }
      const timer = setTimeout(() => {
        $state.mapId = mapId;
        clearTimeout(timer);
      });
    });
  },
  [gotoTitle](data, {
    $state,
    $sound
  }) {
    $sound && $sound.stopAll();
    $state.mapId = null;
  },
  [openShop](shopId, {
    $state,
    $loader
  }) {
    return $loader.loadShop(shopId).then(map => {
      $state.shopId = shopId;
    });
  },
  [closeShop](shopId, {
    $state,
    $loader
  }) {
    $state.shopId = null;
  },
  // 地图事件 DSL 用到的处理器
  [loadMap](data, mixin, next) {
    return this.emit("gotoMap", data, next);
  },
  [setSave](data, {
    $state
  }, next) {
    setSave$1($state, data);
    next && next();
  },
  [checkSave](data, {
    $state
  }) {
    return checkSave$1($state, data);
  },
  [setSaveByStr](data, {
    $state
  }, next) {
    setSaveByStr$1($state, data);
    next && next();
  },
  [checkSaveByStr](data, {
    $state
  }) {
    return checkSaveByStr$1($state, data);
  },
  // 按地图坐标移除地形/事件，存档后仍然生效。
  // 地图 DSL 里的 removeBlock data 是 [x,y] 数组（如 MT2 战士守门），
  // 而 EventBlock 内建事件传的是 "mapId,x,y" 字符串，两种都要兼容。
  [removeBlock](key, {
    $state
  }, next) {
    if (!$state.save.mapsDestroyTerrains) {
      $state.save.mapsDestroyTerrains = {};
    }
    let realKey = key;
    if (Array.isArray(key)) {
      realKey = [$state.mapId || $state.save.mapId, key[0], key[1]].join(",");
    }
    if (realKey != null) {
      $state.save.mapsDestroyTerrains[realKey] = true;
    }
    next && next();
  },
  // 地图 DSL 的 enemy 事件：data 是敌人 id 字符串（如 "yellowKnight"），
  // 需从图集取完整敌人数据再走 battle，并接上后续事件链（如守门战士清掉两扇门）。
  [enemy](data, {
    $state,
    $loader
  }, next) {
    const enemies = $loader.getResource("sprites").enemys;
    const enemyData = typeof data === "string" ? enemies[data] : data;
    if (!enemyData) {
      next && next();
      return;
    }
    $state.enemy = clone(enemyData);
    $state.battleCallback = next || null;
    $state.showBattle = true;
  },
  // DSL：移除另一张地图上的图块，如 MT4 小偷剧情开 MT2 的门 / 修 MT18 的路
  [removeMapBlock](data, {
    $state
  }, next) {
    if (!data || !data.mapId || !data.position) {
      next && next();
      return;
    }
    if (!$state.save.mapsDestroyTerrains) {
      $state.save.mapsDestroyTerrains = {};
    }
    const key = [data.mapId, data.position.x, data.position.y].join(",");
    $state.save.mapsDestroyTerrains[key] = true;
    next && next();
  },
  // 战斗：enemy 是地图上的敌人数据，next 是战斗结束后的回调
  [battle](enemy, {
    $state
  }, next) {
    $state.enemy = enemy;
    $state.battleCallback = next;
    $state.showBattle = true;
  },
  [closeBattle](data, {
    $state
  }) {
    $state.showBattle = false;
    $state.enemy = null;
    $state.battleCallback = null;
  }
};

var ShopList = {
  onClick({
    props
  }) {
    const {
      text
    } = props;
    this.$event.emit(toggleShowShopList);
    this.$event.emit(openShop, text);
  },
  render() {
    return this.$createElement("view", {
      position: {
        x: this.$config.screen.width / 2,
        y: this.$config.screen.height / 2
      },
      size: {
        width: 9,
        height: 8
      },
      align: "center",
      verticalAlign: "middle",
      bgColor: "black",
      border: mediumWhiteBorder
    }, this.$createElement("view", {
      text: "\u9009\u62E9\u5546\u5E97",
      position: {
        x: 4.5,
        y: 0.8
      },
      style: {
        font: font25
      }
    }), this.$createElement(Column, {
      position: {
        x: 1,
        y: 1.5
      },
      render: this.$state.save.shops.map(shopId => {
        // const shop = this.$config.shopList[shopId];
        return this.$createElement("view", {
          text: shopId,
          size: {
            height: 0.7,
            width: 7
          },
          bgColor: "rgba(0,0,0,.5)",
          border: thinWhiteBorder
          // shop={shop}
          ,
          onClick: this.onClick
        });
      })
    }));
  }
};

var Grid = {
  render() {
    const {
      render,
      data,
      columns = 1,
      ...others
    } = this.props;
    return this.$createElement("view", others, data.map((el, index) => {
      const rowIndex = index % columns;
      const columnIndex = index / columns | 0;
      return render(el, {
        rowIndex,
        columnIndex,
        x: rowIndex,
        y: columnIndex
      });
    }));
  }
};

const width$3 = 11;
const height$3 = 11;
var Compass = {
  onClick(e) {
    // 阻断冒泡，否则点击会命中下层操作栏按钮（如「读档」），把刚切好的层覆盖掉
    e.cancelBubble = true;
    const {
      text
    } = e.props || {};
    if (!text) {
      return;
    }
    this.$event.emit("toggleShowCompass");
    this.$event.emit("gotoMap", {
      mapId: text
    });
  },
  render() {
    return this.$createElement("view", {
      align: "center",
      verticalAlign: "middle",
      position: {
        x: this.$config.screen.width / 2,
        y: this.$config.screen.height / 2
      },
      size: {
        width: width$3,
        height: height$3
      },
      bgColor: "black",
      border: {
        width: 2,
        color: "white"
      }
    }, this.$createElement("view", {
      text: "\u9009\u62E9\u697C\u5C42",
      position: {
        x: width$3 / 2,
        y: 0.75
      },
      style: {
        font: font25
      }
    }), this.$createElement(Grid, {
      align: "center",
      position: {
        x: width$3 / 2,
        y: 1.5
      },
      size: {
        width: width$3
      },
      columns: 3,
      data: this.$state.save.floors,
      render: (item, {
        rowIndex,
        columnIndex
      }) => {
        return this.$createElement("view", {
          text: item,
          position: {
            x: 0.6 + rowIndex * 3,
            y: columnIndex * 0.9
          },
          size: {
            height: 0.9,
            width: 2.6
          },
          border: {
            width: 1,
            color: "white"
          },
          onClick: this.onClick
        });
      }
    }));
  }
};

const width$2 = 8;
const height$2 = 10;
var Shop = {
  onCreate() {
    const {
      shopId
    } = this.$state;
    this.shopJSON = this.$loader.getResource("shops")[shopId];
    if (!this.$state.save.shops.includes(shopId)) {
      this.$state.save.shops.push(shopId);
    }
    this.textArr = this.shopJSON.text.split(/\n/);
  },
  onConfirm(option, index) {
    const {
      need,
      effect
    } = option;
    if (need) {
      if (this.$event.emit("checkSaveByStr", need)) {
        this.$event.emit("setSaveByStr", need);
        this.$event.emit("setSaveByStr", effect);
      } else {
        this.$event.emit("message", "不行");
      }
    } else {
      this.$state.shopId = null;
    }
  },
  // 退出按钮：走 closeShop handler 统一清理 shopId，不直接改 $state
  onExit() {
    this.$event.emit("closeShop");
  },
  renderText() {
    return this.textArr.map((text, index) => this.$createElement("view", {
      position: {
        y: index / 2
      },
      text: text
    }));
  },
  render() {
    return this.$createElement("view", {
      position: {
        x: this.$config.screen.width / 2,
        y: this.$config.screen.height / 2
      },
      size: {
        width: width$2,
        height: height$2
      },
      align: "center",
      verticalAlign: "middle",
      bgColor: "black",
      border: mediumWhiteBorder
    }, this.$createElement("view", {
      text: this.shopJSON.title,
      position: {
        x: width$2 / 2,
        y: 0.8
      },
      style: {
        font: font25
      }
    }), this.$createElement("view", {
      position: {
        x: width$2 / 2,
        y: 2
      }
    }, this.renderText()), this.$createElement(Select, {
      position: {
        x: width$2 / 2,
        y: 5
      },
      options: this.shopJSON.choices,
      onConfirm: this.onConfirm
    }), this.$createElement("view", {
      text: "\u9000\u51FA",
      position: {
        x: width$2 / 2,
        y: height$2 - 1
      },
      size: {
        width: 3,
        height: 1
      },
      align: "center",
      border: mediumWhiteBorder,
      onClick: this.onExit
    }));
  }
};

var Battle = {
  onCreate() {
    this.enemy = JSON.parse(JSON.stringify(this.$state.enemy));
    this.callback = this.$state.battleCallback || null;
    this.turn = false;
    this.tick = 0;
    this.battleMsg = null;
    this.styles = {
      battle: {
        x: 1,
        y: 1,
        width: 16,
        height: 11,
        fontSize: 20
      }
    };
    this.loop = this.createLoop(1.5, 2, 2, 1 / 32, true);
    this.proprety = [{
      text: '名称',
      key: 'name'
    }, {
      text: '生命',
      key: 'hp'
    }, {
      text: '攻击',
      key: 'atk'
    }, {
      text: '防御',
      key: 'def'
    }];
  },
  onClick() {
    if (this.battleMsg) {
      const callback = this.callback;
      if (this.lose) {
        // 战败：敌人不移除，也不继续后续事件链；血量兜底回到 1 避免负数卡死
        this.$state.save.hero.hp = Math.max(1, this.$state.save.hero.hp);
        this.$event.emit('closeBattle');
        this.$event.emit('message', '战斗失败，你被送回了序章');
        this.$event.emit('gotoMap', {
          mapId: 'MT0',
          position: {
            x: 6,
            y: 10
          }
        });
      } else if (this.stalemate) {
        // 僵局：双方都破不了防，伤害恒为 0。允许撤退，敌人保留、事件链不推进
        this.$event.emit('closeBattle');
        this.$event.emit('message', '攻击不足，已撤退');
      } else {
        this.$event.emit('closeBattle');
        callback && callback();
      }
    }
    return true;
  },
  calc() {
    const enemy = this.enemy;
    if (!enemy || this.lose || this.battleMsg) {
      return;
    }
    const save = this.$state.save;
    const hero = save.hero;
    const tick = 3;
    // 僵局检测：双方攻击都不足以破防时，原逻辑 tick 会无限空转、battleMsg 永不出现，
    // 玩家无法结束战斗。改为直接给出撤退提示，点击后退出且不推进事件链。
    if (hero.atk - enemy.def <= 0 && enemy.atk - hero.def <= 0) {
      this.stalemate = true;
      this.battleMsg = '攻击不足以破防，点击撤退';
      return;
    }
    if (enemy.hp > 0) {
      this.tick++;
      if (this.tick === tick) {
        if (this.turn) {
          const atk = enemy.atk - hero.def;
          if (atk > 0) {
            hero.hp -= atk;
          }
          if (hero.hp <= 0) {
            hero.hp = 0;
            this.lose = true;
            this.battleMsg = '战斗失败';
            this.turn = !this.turn;
            this.tick = 0;
            return;
          }
        } else {
          const atk = hero.atk - enemy.def;
          if (atk > 0) {
            enemy.hp -= atk;
          }
          if (enemy.hp <= 0) {
            enemy.hp = 0;
            const {
              exp,
              money
            } = enemy;
            hero.exp += exp;
            save.money += money;
            this.battleMsg = `战斗胜利，获得${money}金币，${exp}经验`;
          }
        }
        this.turn = !this.turn;
        this.tick = 0;
      }
    }
  },
  renderProperty(data, align) {
    return this.proprety.map((item, index) => {
      const value = item.key === 'name' ? data.cnName || data.name : data[item.key];
      return this.$createElement("view", {
        position: {
          y: index
        },
        key: item.key
      }, this.$createElement("view", {
        text: item.text,
        position: {
          x: 0
        },
        size: {
          width: 4,
          height: 1
        },
        style: {
          textAlign: 'left'
        }
      }), this.$createElement("view", {
        text: value,
        position: {
          x: 4
        },
        size: {
          width: 4,
          height: 1
        },
        style: {
          textAlign: align
        }
      }));
    });
  },
  render() {
    this.calc();
    const enemy = this.enemy;
    if (!enemy) {
      return null;
    }
    const hero = this.$state.save.hero;
    const y = this.loop();
    const s = this.styles.battle;
    return this.$createElement("view", {
      image: "Battlebacks/mota.jpg",
      position: {
        x: s.x,
        y: s.y
      },
      size: {
        width: s.width,
        height: s.height
      },
      style: {
        font: `${s.fontSize}px 楷体`
      },
      onClick: this.onClick
    }, this.battleMsg && this.$createElement("view", {
      position: {
        y: 8
      },
      size: {
        width: 15,
        height: 1
      },
      style: {
        font: '24px 楷体',
        textAlign: 'center'
      }
    }, this.$createElement("view", {
      text: this.battleMsg,
      size: {
        width: 15,
        height: 1
      }
    }), this.$createElement("view", {
      text: "\u2193",
      position: {
        x: 8,
        y
      },
      size: {
        width: 1,
        height: 1
      }
    })), this.$createElement("view", {
      position: {
        x: 1,
        y: 1
      }
    }, this.$createElement("view", {
      image: "enemys",
      position: {
        x: 1,
        y: 4.5
      },
      size: {
        width: 2,
        height: 2
      },
      sposition: {
        sx: 0,
        sy: enemy.sy
      },
      spixelRatio: {
        swidth: 1,
        sheight: 1
      }
    }), this.renderProperty(enemy, 'right')), this.$createElement("view", {
      text: "VS",
      position: {
        x: 6.5,
        y: 2
      },
      size: {
        width: 2,
        height: 2
      },
      style: {
        font: '24px 楷体'
      }
    }), this.$createElement("view", {
      position: {
        x: 10,
        y: 1
      }
    }, this.$createElement("view", {
      image: "Characters/hero.png",
      position: {
        x: 1,
        y: 4.5
      },
      size: {
        width: 2,
        height: 2
      },
      sposition: {
        sx: 0,
        sy: 0
      },
      spixelRatio: {
        swidth: 1,
        sheight: 1
      }
    }), this.renderProperty(hero, 'left')));
  }
};

var Table = {
  render() {
    const {
      dataSource,
      columns,
      dataExtra,
      rowStep = 1,
      startY = 0
    } = this.props;
    let y = 1;
    return this.$createElement("view", this.props, dataSource.map((rowData, rowIndex) => {
      let x = 0;
      return columns.map((column, columnIndex) => {
        const {
          title,
          dataIndex,
          width = 1,
          height = 1,
          render
        } = column;
        return this.$createElement("view", {
          position: {
            x: x,
            y: startY + rowIndex * rowStep
          }
          // size={{ width, height }}
          ,
          right: x = x + width,
          bottom: y = y + height
        }, render ? render.call(this, {
          rowData,
          rowIndex,
          columnIndex,
          column,
          // data: rowData[dataIndex],
          dataExtra
        }) : this.$createElement("view", {
          text: rowData[dataIndex]
        }));
      });
    }));
  }
};

const PAGE_SIZE = 10;
const columns = [{
  title: null,
  width: 1,
  height: 1.2,
  render({
    rowIndex
  }) {
    return this.$createElement("view", {
      image: "enemys"
      // position={{ x, y }}
      ,
      sposition: {
        sx: 0,
        sy: rowIndex
      },
      size: {
        width: 1,
        height: 1
      }
      // bgColor={"yellow"}
      // border={{ width: 3 }}
    });
  }
}, {
  title: "名字",
  width: 2.5,
  height: 1,
  dataIndex: "name",
  render({
    rowData,
    column
  }) {
    return this.$createElement("view", {
      text: rowData[column.dataIndex],
      size: {
        width: column.width,
        height: column.height
      }
      // bgColor={"red"}
    });
  }
}, {
  title: "生命",
  width: 1.5,
  height: 1,
  dataIndex: "hp",
  render({
    rowData,
    column
  }) {
    return this.$createElement("view", {
      text: rowData[column.dataIndex],
      size: {
        width: column.width,
        height: column.height
      }
      // bgColor={"#ccc"}
    });
  }
}, {
  title: "攻击",
  width: 2,
  height: 1,
  dataIndex: "atk",
  render({
    rowData,
    column
  }) {
    return this.$createElement("view", {
      text: rowData[column.dataIndex],
      size: {
        width: column.width,
        height: column.height
      }
      // bgColor={"#abc"}
    });
  }
}, {
  title: "防御",
  width: 2,
  height: 1,
  dataIndex: "def",
  render({
    rowData,
    column
  }) {
    return this.$createElement("view", {
      text: rowData[column.dataIndex],
      size: {
        width: column.width,
        height: column.height
      }
      // bgColor={"#eee"}
    });
  }
}, {
  title: "损失",
  width: 2,
  height: 0.7,
  dataIndex: "battleResult",
  render({
    rowData,
    column
  }) {
    return this.$createElement("view", {
      text: rowData[column.dataIndex],
      size: {
        width: column.width,
        height: column.height
      }
    });
  }
}];
function checkBattle(enemy, hero) {
  if (hero.atk > enemy.def) {
    if (hero.def >= enemy.atk) {
      return 0;
    } else {
      const atkCount = Math.floor(enemy.hp / (hero.atk - enemy.def));
      const needHp = (enemy.atk - hero.def) * atkCount;
      return hero.hp > needHp ? needHp : this.$createElement("view", {
        style: {
          fillStyle: "red",
          height: 1
        }
      }, needHp);
    }
  } else {
    return "-";
  }
}
var EnemyInfo = {
  onCreate() {
    const hero = this.$state.save.hero;
    this.dataSource = Object.values(this.$loader.getResource("sprites").enemys).map(enemy => ({
      ...enemy,
      battleResult: checkBattle(enemy, hero)
    }));
    this.page = 0;
  },
  turnPage(delta) {
    const max = Math.max(0, Math.ceil(this.dataSource.length / PAGE_SIZE) - 1);
    const p = this.page + delta;
    this.page = p < 0 ? 0 : p > max ? max : p;
  },
  onPrev(e) {
    e.cancelBubble = true;
    this.turnPage(-1);
  },
  onNext(e) {
    e.cancelBubble = true;
    this.turnPage(1);
  },
  onClick() {
    this.$event.emit(toggleShowEnemyInfo);
  },
  render() {
    const start = this.page * PAGE_SIZE;
    const pageData = this.dataSource.slice(start, start + PAGE_SIZE).map((row, i) => ({
      ...row,
      sy: row.sy != null ? row.sy : start + i
    }));
    const max = Math.max(0, Math.ceil(this.dataSource.length / PAGE_SIZE) - 1);
    const pagedColumns = columns.map(col => {
      if (col.title === null) {
        return {
          ...col,
          render: ({
            rowData
          }) => this.$createElement("view", {
            image: "enemys",
            sposition: {
              sx: 0,
              sy: rowData.sy
            },
            size: {
              width: 1,
              height: 1
            }
          })
        };
      }
      return col;
    });
    return this.$createElement("view", {
      position: {
        x: this.$config.screen.width / 2,
        y: this.$config.screen.height / 2
      },
      size: {
        width: 11,
        height: 11
      },
      align: "center",
      verticalAlign: "middle",
      bgColor: "black",
      border: {
        width: 2,
        color: "white"
      },
      onClick: this.onClick
    }, this.$createElement("view", {
      text: "\u602A\u7269\u56FE\u9274",
      position: {
        x: 3.5,
        y: 0.45
      },
      style: {
        font: "20px 楷体"
      }
    }), this.$createElement("view", {
      text: `第${this.page + 1}/${max + 1}页`,
      position: {
        x: 8,
        y: 0.45
      },
      style: {
        font: "16px 楷体"
      }
    }), this.$createElement("view", {
      position: {
        x: 0.3,
        y: 1
      }
    }, this.$createElement(Table, {
      dataSource: pageData,
      columns: pagedColumns,
      rowStep: 0.82
    })), this.$createElement("view", {
      text: "\u4E0A\u4E00\u9875",
      position: {
        x: 2.6,
        y: 10
      },
      size: {
        width: 3,
        height: 1
      },
      align: "center",
      border: {
        width: 1,
        color: "white"
      },
      style: {
        font: "18px 楷体"
      },
      onClick: this.onPrev
    }), this.$createElement("view", {
      text: "\u4E0B\u4E00\u9875",
      position: {
        x: 8.4,
        y: 10
      },
      size: {
        width: 3,
        height: 1
      },
      align: "center",
      border: {
        width: 1,
        color: "white"
      },
      style: {
        font: "18px 楷体"
      },
      onClick: this.onNext
    }));
  }
};

const width$1 = 10;
const height$1 = 11;
var Config = {
  onClick(e) {
    // 阻断冒泡，避免误触下层地图/操作栏
    e.cancelBubble = true;
    const {
      text
    } = e.props || {};
    if (!text) {
      return;
    }
    this.$event.emit("toggleShowConfig");
    this.$event.emit("gotoMap", {
      mapId: text
    });
  },
  render() {
    return this.$createElement("view", {
      align: "center",
      verticalAlign: "middle",
      position: {
        x: this.$config.screen.width / 2,
        y: this.$config.screen.height / 2
      },
      size: {
        width: width$1,
        height: height$1
      },
      bgColor: "black",
      border: {
        width: 2,
        color: "white"
      }
    }, this.$createElement("view", {
      text: "\u8BBE\u7F6E \xB7 \u697C\u5C42",
      position: {
        x: width$1 / 2,
        y: 0.8
      },
      style: {
        font: font25
      }
    }), this.$createElement(Grid, {
      align: "center",
      position: {
        x: width$1 / 2,
        y: 1.5
      },
      size: {
        width: width$1 - 1,
        height: height$1
      },
      columns: 3,
      data: this.$state.save.floors,
      render: (item, {
        rowIndex,
        columnIndex
      }) => {
        return this.$createElement("view", {
          text: item,
          position: {
            x: 0.2 + rowIndex * 3,
            y: columnIndex * 0.9
          },
          size: {
            height: 0.9,
            width: 2.6
          },
          border: {
            width: 1,
            color: "white"
          },
          onClick: this.onClick
        });
      }
    }));
  }
};

const width = 10;
const height = 11;
var Statistics = {
  onClick(e) {
    // 阻断冒泡，避免误触下层地图/操作栏
    e.cancelBubble = true;
    const {
      text
    } = e.props || {};
    if (!text) {
      return;
    }
    this.$event.emit("toggleStaticList");
    this.$event.emit("gotoMap", {
      mapId: text
    });
  },
  render() {
    return this.$createElement("view", {
      align: "center",
      verticalAlign: "middle",
      position: {
        x: this.$config.screen.width / 2,
        y: this.$config.screen.height / 2
      },
      size: {
        width,
        height
      },
      bgColor: "black",
      border: {
        width: 2,
        color: "white"
      }
    }, this.$createElement("view", {
      text: "\u697C\u5C42\u7EDF\u8BA1",
      position: {
        x: width / 2,
        y: 0.8
      },
      style: {
        font: font25
      }
    }), this.$createElement(Grid, {
      align: "center",
      position: {
        x: width / 2,
        y: 1.5
      },
      size: {
        width: width - 1,
        height
      },
      columns: 3,
      data: this.$state.save.floors,
      render: (item, {
        rowIndex,
        columnIndex
      }) => {
        return this.$createElement("view", {
          text: item,
          position: {
            x: 0.2 + rowIndex * 3,
            y: columnIndex * 0.9
          },
          size: {
            height: 0.9,
            width: 2.6
          },
          border: {
            width: 1,
            color: "white"
          },
          onClick: this.onClick
        });
      }
    }));
  }
};

const playSound = "playSound";
var soundEvent = {
  // 地图 DSL 里的 playSound 事件把文件名放在 name 字段
  // （如 MT22 的 {"type":"playSound","name":"unlockCtrl.mp3"}），
  // 而不是 data。两种格式都兼容；默认按 se 音效目录播放。
  [playSound](data, {
    $state,
    $sound,
    $loader
  }) {
    const evt = data && typeof data === "object" ? data : null;
    const name = evt ? evt.name || evt.data || evt.file : data;
    const type = evt && evt.type && /^(bgm|se|enemy)$/.test(evt.type) ? evt.type : "se";
    if (!name || !$sound) {
      return null;
    }
    return $sound.play(type, name);
  }
};

const getItems = "getItems";
const getItem = "getItem";
var itemEvent = {
  // 支持两种数据格式：
  //   { yellowKey: 1, blueKey: 2 }  （地图 DSL，MT0 仙子用这种）
  //   ["redKey", "redKey"] / { array: [...] }
  [getItems](dataList, mixin, next) {
    if (dataList && !Array.isArray(dataList) && !dataList.array) {
      const items = mixin.$state.save.items || (mixin.$state.save.items = {});
      Object.entries(dataList).forEach(([name, count]) => {
        items[name] = (items[name] || 0) + (Number(count) || 1);
      });
    } else {
      const list = dataList && dataList.array || dataList || [];
      list.forEach(item => this.emit(getItem, item));
    }
    next && next();
  },
  // data 可以是字符串（道具名），也可以是 { 名称: 数量 } 单键对象
  [getItem](data, {
    $state
  }, next) {
    const items = $state.save.items || ($state.save.items = {});
    if (data && typeof data === "object" && !Array.isArray(data)) {
      Object.entries(data).forEach(([name, count]) => {
        items[name] = (items[name] || 0) + (Number(count) || 1);
      });
    } else {
      items[data] = (items[data] || 0) + 1;
    }
    next && next();
  }
};

var index = {
  onCreate() {
    this.$event.registry(commonEvent, motaEvent, soundEvent, itemEvent);

    // 地图图块注册表：EventBlock 挂载/销毁时登记，供摇杆逐格移动复用交互逻辑
    this.$state.blockRegistry = Object.create(null);
    this.$event.on("registerBlock", ({
      key,
      block
    }) => {
      this.$state.blockRegistry[key] = block;
    });
    this.$event.on("unregisterBlock", key => {
      delete this.$state.blockRegistry[key];
    });
  },
  renderWindow() {
    const {
      $state
    } = this;
    const {
      mapId
    } = $state;
    const map = this.$loader.getResource("maps")[mapId];
    // const map = null;
    if (map) {
      const {
        text,
        movie
      } = map;
      if (text) {
        return this.$createElement(ScrollText, null);
      } else if (movie) {
        return this.$createElement(Movie, null);
      } else {
        // key=mapId：换层时强制重建 Window→Floor 子树，否则 diff 复用实例，
        // Floor.onCreate 不重跑，mapJSON/mapTerrainsData 停留在上一层
        return this.$createElement(Window, {
          key: mapId
        });
      }
    } else {
      return this.$createElement(Title, null);
    }
  },
  renderModal() {
    const {
      $state
    } = this;
    const {
      shopId,
      showShopList,
      showEnemyInfo,
      showCompass,
      showBattle,
      showConfig,
      showStatistics
    } = $state || {};
    return this.$createElement("view", null, this.$createElement(Modal, {
      show: showEnemyInfo,
      onClose: () => $state.showEnemyInfo = false
    }, this.$createElement(EnemyInfo, null)), this.$createElement(Modal, {
      show: showCompass,
      onClose: () => $state.showCompass = false
    }, this.$createElement(Compass, null)), this.$createElement(Modal, {
      show: showShopList,
      onClose: () => $state.showShopList = false
    }, this.$createElement(ShopList, null)), this.$createElement(Modal, {
      show: shopId,
      onClose: () => this.$event.emit("closeShop")
    }, this.$createElement(Shop, null)), this.$createElement(Modal, {
      show: showConfig,
      onClose: () => $state.showConfig = false
    }, this.$createElement(Config, null)), this.$createElement(Modal, {
      show: showStatistics,
      onClose: () => $state.showStatistics = false
    }, this.$createElement(Statistics, null)), this.$createElement(Modal, {
      show: showBattle
    }, this.$createElement(Battle, null)));
  },
  render() {
    // return <Demo />

    const {
      $loader
    } = this;
    if ($loader.getLoading()) {
      return this.$createElement(Loading, null);
    } else {
      return this.$createElement("view", null, this.renderWindow(), this.renderModal(), this.$createElement(Msg, null), this.$createElement(Talk, null), this.$createElement(FPS, null));
    }
  }
};

export { index as default };
//# sourceMappingURL=Game.js.map
