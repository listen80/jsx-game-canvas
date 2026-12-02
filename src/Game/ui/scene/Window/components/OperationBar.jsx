export default {
  onCreate() {
    this.wrapProps = {
      position: { x: 18, y: 1 },
      style: { font: "24px 楷体" },
      // 保留空 handler：该 view 需占据命中区域，删掉会改变点击分发
      onClick() {},
    };
  },

  onClick({ props }) {
    const { event, data } = props;
    if (event) {
      this.$event.emit(event, data);
    }
  },

  render() {
    const { mapId } = this.$state;
    const map = this.$loader.getResource("maps")[mapId];
    const rowProperty = [
      {
        // 游戏标题：点击返回标题场景（可重新开始 / 继续 / 读档）
        text: this.$config.title,
        sposition: { sy: 0 },
        event: "gotoTitle",
      },
      {
        // 当前楼层名：点击提示本层信息。MT23e/s/w 都叫「第23层·X」，
        // 比普通层名长，用 fontSize 字段给文字区单独设小字号，避免溢出右栏。
        text: map.name,
        fontSize: map.name && map.name.length > 4 ? "16px 楷体" : "24px 楷体",
        sposition: { sy: 1 },
        event: "message",
        data: `当前楼层：${map.name}（${mapId}）`,
      },
      {
        text: "怪物",
        sposition: { sy: 11 },
        event: "toggleShowEnemyInfo",
      },
      {
        text: "罗盘",
        sposition: { sy: 12 },
        event: "toggleShowCompass",
      },
      {
        text: "商店",
        sposition: { sy: 13 },
        event: "toggleShowShopList",
      },
      {
        text: "统计",
        sposition: { sy: 17 },
        event: "toggleStaticList",
      },
      {
        text: "读档",
        sposition: { sy: 15 },
        event: "loadGame",
      },
      {
        text: "存档",
        sposition: { sy: 14 },
        event: "saveGame",
      },
      {
        text: "设置",
        sposition: { sy: 16 },
        event: "toggleShowConfig",
      },
    ];
    const size = { width: 1, height: 1 };

    return (
      <view {...this.wrapProps}>
        {rowProperty.map(({ sposition, text, event, data, fontSize }, index) => {
          return (
            <view
              // 命中判定按 Math.floor(gameX/gameY) 取整到整数格，
              // 所以行距必须是整数、并自带 height:1，才能做到所见即所点。
              // 原先 y=index*1.2+0.2 且无 height，导致按钮只有很窄一条能点中。
              position={{ y: index }}
              size={{ width: 4, height: 1 }}
              event={event}
              data={data}
              onClick={this.onClick}
            >
              <icon image="icons" size={size} sposition={sposition} />
              <text
                position={{ x: 1.5 }}
                size={{ height: 1, width: 2.5 }}
                style={fontSize ? { font: fontSize } : undefined}
                // text={text}
                bgColor={"rgba(0,0,0,.5)"}
              >
                {text}
              </text>
            </view>
          );
        })}
      </view>
    );
  },
};
