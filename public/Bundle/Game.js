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

var Talk$1 = {
  onCreate() {
    this.$event.on("talk", ($state, data, next) => {
      this.talks = data;
      this.next = next;
    });
  },
  onClose() {
    this.talks = null;
    this.next();
  },
  render() {
    return this.talks ? this.$createElement(Talk, {
      talks: this.talks,
      onClose: this.onClose
    }) : null;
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
      text,
      bgm
    } = this.$state.map;
    this.mapBgm = this.$sound.play("bgm", bgm);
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
      // size: {
      //   width: (continueMessageFontSize / 32) * 4,
      //   height: continueMessageFontSize / 32,
      // },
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
  onDestroy() {
    this.mapBgm.pause();
  },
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
    event,
    data
  }, e) {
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
      event
    }, index) => {
      return this.$createElement("view", {
        position: {
          y: index * 1.2 + 0.2
        },
        size: {
          width: 4
        },
        event: event,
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
    image: type,
    sy: spritesInfo.sy,
    type,
    name,
    maxInterval: 10,
    maxTick
  };
  return data;
}
var EventBlock = {
  name: "EventBlock",
  onCreate() {
    this.value = this.props.value;
    if (this.value) {
      this.data = transform(this.props.value, this.$loader);
      this.event = this.props.event;
    }
  },
  runEvent(i = 0) {
    const e = this.event[i];
    if (!e) {
      return;
    }
    const {
      data,
      type,
      next,
      condition,
      yes,
      no
    } = e;
    if (type === "if") {
      if (this.$event.emit("checkSaveByStr", condition)) {
        this.event = yes;
        this.runEvent();
      } else {
        if (Array.isArray(no)) {
          this.event = no;
          this.runEvent();
        } else {
          this.runEvent(i + 1);
        }
      }
    } else if (type === "removeSelf") {
      this.$event.emit("removeMapEventByKey", this.props.id, () => this.runEvent(i + 1));
    } else {
      this.$event.emit(type, data, () => this.runEvent(i + 1));
    }
  },
  onZhuangji() {
    const {
      type,
      enemy,
      name
    } = this.data;
    if (this.props.event) {
      this.event = this.props.event;
      this.runEvent();
      return;
    }
    if (type === "enemys") {
      this.event = [{
        type: "battle",
        data: enemy
      }, {
        type: "removeMapEventByKey",
        data: this.props.id
      }];
      this.runEvent();
    } else if (type === "items") {
      const item = this.$state.items[name];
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
          type: "removeMapEventByKey",
          data: this.props.id
        }];
        this.runEvent();
      } else if (type === "update") {
        this.event = [{
          type: "setSaveByStr",
          data: property
        }, {
          type: "removeMapEventByKey",
          data: this.props.id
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
          this.$event.emit("removeMapEventByKey", this.props.id);
          this.$sound.play("se", "door.mp3");
          return true;
        }
        const i18n = ["黄色钥匙", "红色钥匙", "蓝色钥匙"];
        this.$event.emit("message", `你没有${i18n[terrains.indexOf(name)]}`);
      }
    }
  },
  onClick() {
    this.data;
    this.props?.onClick?.(this);
    return true;
  },
  render() {
    if (!this.value) {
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
    return this.$createElement("view", {
      image: "Characters/hero.png",
      position: this.$state.save.position,
      size: {
        width: 1,
        height: 1
      }
    });
  }
};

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
    this.mapsDestroyTerrains = this.$state.save.mapsDestroyTerrains;
    this.mapsDestroyEvents = this.$state.save.mapsDestroyEvents;
    console.log(this.mapJSON);
    const {
      bgm
    } = this.mapJSON;
    if (bgm) {
      this.mapBgm = this.$sound.play("bgm", bgm);
    }
    this.mapTerrainsData = this.getMapTerrainsDataX();
    this.mapEventsData = this.getMapEventsDataX();
  },
  onDestroy() {
    if (this.mapBgm) {
      this.mapBgm.pause();
    }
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
        // 地图上就是空
        if (mapIndexValue === 0) {
          return null;
        }
        //
        const key = this.getKey(mapId, x, y);
        if (this.mapsDestroyTerrains[key]) {
          return null;
        }
        return mapIndexValue;
      });
    });
  },
  getMapEventsDataX() {
    return this.mapJSON.mapEvents.slice();
  },
  onEventClick(block) {
    const {
      x,
      y
    } = block.props;
    const {
      height,
      width
    } = this.$state.map;
    const {
      map
    } = this;
    this.$event.emit("setPath", {
      map: {
        height,
        width,
        map
      },
      dist: {
        x,
        y
      }
    });
  },
  renderMapTerrains() {
    return this.mapTerrainsData.map(row => row.map(props => props ? this.$createElement("view", props) : null));
  },
  onClickx(e) {
    const gameX = e.gameX;
    const gameY = e.gameY;
    this.$state.save.position.x = gameX - this.position.x;
    this.$state.save.position.y = gameY - this.position.y;
  },
  onkeydown(e) {
    console.log(e);
  },
  render() {
    // 1 障碍物
    // 2 敌人
    // 3 道具
    // 4 事件
    return this.$createElement("view", _extends({}, this.mapContainerProps, {
      onClick: this.onClickx
    }), this.mapTerrainsData.map((row, y) => {
      return row.map((value, x) => {
        return value ? this.$createElement(EventBlock, {
          value: value,
          x: x,
          y: y
        }) : null;
      });
    }), this.mapEventsData.map(item => {
      return this.$createElement(EventBlock, _extends({}, item, {
        onClick: console.log
      }));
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
    return this.$createElement("view", this.wrapProps, this.$createElement(BlueWall, null), this.$createElement(StatusBar, null), this.$createElement(OperationBar, null), this.$createElement(Floor, null));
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
      onClick() {
        props.onClick?.();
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

function saveGame$1(save) {
  return setStorage('game', save);
}
function loadGame$1() {
  return getStorage('game');
}

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

const startGame = "startGame";
const endGame = "endGame";
const loadGame = "loadGame";
const saveGame = "saveGame";
const gotoMap = "gotoMap";
const gotoTitle = "gotoTitle";
const openShop = "openShop";
const closeShop = "closeShop";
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
  [gotoMap](mapId, {
    $state,
    $loader
  }) {
    $state.mapId = null;
    return $loader.loadMap(mapId).then(map => {
      const timer = setTimeout(() => {
        $state.mapId = mapId;
        clearTimeout(timer);
      });
    });
  },
  [gotoTitle](data, {
    $state
  }) {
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

var ShopList = {
  onClick({
    text
  }) {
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
  onClick({
    props
  }) {
    const {
      text
    } = props;
    this.$event.emit("toggleShowCompass");
    this.$event.emit("gotoMap", {
      map: text,
      x: 6,
      y: 11,
      sx: 0,
      sy: 0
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
const height$2 = 9;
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
    }));
  }
};

var Battle = {
  onCreate() {
    this.enemy = JSON.parse(JSON.stringify(this.$state.enemy));
    this.callback = callback;
    this.turn = false;
    this.tick = 0;
    this.battleMsg = null;
    this.styles = {
      battle: {
        x: 1,
        y: 1,
        width: 16,
        height: 11,
        fontSize: 20,
        borderWidth: 3,
        borderColor: '#deb887',
        swidth: 640 / 32,
        sheight: 320 / 32
      },
      enemy: {
        x: 1,
        y: 1
      },
      hero: {
        x: 10,
        y: 1
      },
      heroImageStyle: {
        x: 1,
        y: 4.5,
        swidth: 1,
        sheight: 1,
        width: 2,
        height: 2,
        sy: 0
      },
      enemyImageStyle: {
        x: 1,
        y: 4.5,
        swidth: 1,
        sheight: 1,
        width: 2,
        height: 2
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
    // this.$event.on("battle", ($state, enemy, callback) => {
    //   this.enemy = JSON.parse(JSON.stringify(enemy));
    //   this.callback = callback;
    //   this.turn = false;
    //   this.tick = 0;
    //   this.battleMsg = null;
    // });

    // this.$event.on("enemy", ($state, id, callback) => {});
  },
  onClick() {
    if (this.battleMsg) {
      this.enemy = null;
      this.callback && this.callback();
    }
    return true;
  },
  calc() {
    const enemy = this.enemy;
    const save = this.$state.save;
    const hero = save.hero;
    const tick = 3;
    if (enemy.hp > 0) {
      this.tick++;
      if (this.tick === tick) {
        // isDev || this.$sound.play('se', 'attack.mp3')

        if (this.turn) {
          const atk = enemy.atk - hero.def;
          if (atk > 0) {
            hero.hp -= atk;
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
  render() {
    this.calc();
    const enemy = this.enemy;
    const hero = this.$state.save.hero;
    ({
      x: 1,
      y: 4.5,
      swidth: 1,
      sheight: 1,
      width: 2,
      height: 2,
      sy: enemy.sy * 1
    });
    const size64 = 64;
    const vsStyle = {
      x: 5 + 1.5,
      y: 2,
      height: size64,
      width: size64
    };
    const y = this.loop();
    const msgStyle = {
      fontSize: 24,
      height: 1,
      y: 8,
      width: 15,
      textAlign: 'center'
    };
    const {
      styles
    } = this;
    return this.$createElement("view", {
      image: "Battlebacks/mota.jpg",
      style: this.styles.battle,
      onClick: this.onClick
    }, this.battleMsg && this.$createElement("view", {
      style: msgStyle
    }, this.battleMsg, this.$createElement("view", {
      style: {
        x: 8,
        y,
        height: 1
      }
    }, "\u2193")), this.$createElement("view", {
      style: this.styles.enemy
    }, this.$createElement("view", {
      image: "enemys",
      style: styles.enemyImageStyle
    }), this.proprety.map((item, index) => {
      return this.$createElement("view", {
        style: {
          x: 0 * 1,
          y: index * 1
        }
      }, this.$createElement("view", {
        style: {
          width: 4,
          textAlign: 'left',
          height: 1
        }
      }, item.text), this.$createElement("view", {
        style: {
          width: 4,
          textAlign: 'right',
          height: 1
        }
      }, enemy[item.key]));
    })), this.$createElement("view", {
      style: vsStyle
    }, "VS"), this.$createElement("view", {
      style: this.styles.hero
    }, this.$createElement("view", {
      image: "Characters/hero.png",
      style: styles.heroImageStyle
    }), this.proprety.map((item, index) => {
      return this.$createElement("view", {
        style: {
          x: 0 * 1,
          y: index * 1
        }
      }, this.$createElement("view", {
        style: {
          width: 4,
          textAlign: 'left',
          height: 1
        }
      }, hero[item.key]), this.$createElement("view", {
        style: {
          width: 4,
          textAlign: 'right',
          height: 1
        }
      }, item.text));
    })));
  }
};

var Table = {
  render() {
    const {
      dataSource,
      columns,
      dataExtra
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
            y: rowIndex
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
var EnemyInfo = {
  onCreate() {
    this.dataSource = Object.values(this.$loader.getResource("sprites").enemys);
    console.log(this.dataSource);
  },
  onClick() {
    this.$event.emit(toggleShowEnemyInfo);
  },
  render2() {
    const {
      dataSource
    } = this;
    return this.$createElement("view", {
      position: {
        x: this.$config.screen.width / 2,
        y: this.$config.screen.height / 2
      },
      size: {
        width: 9,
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
    }, this.$createElement(Table, {
      dataSource: dataSource,
      columns: columns
    }));
  },
  render() {
    return this.$createElement("view", {
      position: {
        x: this.$config.screen.width / 2,
        y: this.$config.screen.height / 2
      },
      size: {
        width: 9,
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
    }, this.$createElement(Grid, {
      data: this.dataSource,
      render: (item, {
        x,
        y
      }) => {
        return this.$createElement("view", {
          position: {
            x: x,
            y: y
          },
          text: item.name
        });
      }
    }));
  }
};

const width$1 = 10;
const height$1 = 11;
var Config = {
  onClick({
    text
  }) {
    this.$event.emit("toggleShowCompass");
    this.$event.emit("gotoMap", {
      map: text,
      x: 6,
      y: 11,
      sx: 0,
      sy: 0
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
      text: "\u9009\u62E9\u697C\u5C42",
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
      columnWidth: 3,
      render: this.$state.save.floors.map(floor => {
        return this.$createElement("view", {
          text: floor,
          position: {
            x: 0.2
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
      })
    }));
  }
};

const width = 10;
const height = 11;
var Statistics = {
  onClick({
    text
  }) {
    this.$event.emit("toggleShowCompass");
    this.$event.emit("gotoMap", {
      map: text,
      x: 6,
      y: 11,
      sx: 0,
      sy: 0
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
      text: "\u9009\u62E9\u697C\u5C42",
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
      columnWidth: 3,
      render: this.$state.save.floors.map(floor => {
        return this.$createElement("view", {
          text: floor,
          position: {
            x: 0.2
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
      })
    }));
  }
};

const playSound = "playSound";
var soundEvent = {
  [playSound](data, {
    $state,
    $sound,
    $loader
  }) {
    return $sound.play(data);
  }
};

var index = {
  onCreate() {
    this.$event.registry(commonEvent, motaEvent, soundEvent);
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
        return this.$createElement(Window, null);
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
      show: showCompass
    }, this.$createElement(Compass, null)), this.$createElement(Modal, {
      show: showShopList
    }, this.$createElement(ShopList, null)), this.$createElement(Modal, {
      show: shopId
    }, this.$createElement(Shop, null)), this.$createElement(Modal, {
      show: showConfig
    }, this.$createElement(Config, null)), this.$createElement(Modal, {
      show: showStatistics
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
      return this.$createElement("view", null, this.renderWindow(), this.renderModal(), this.$createElement(Msg, null), this.$createElement(Talk$1, null), this.$createElement(FPS, null));
    }
  }
};

export { index as default };
//# sourceMappingURL=Game.js.map
