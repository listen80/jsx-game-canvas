import Table from "@/components/Data/Table";
import { toggleShowEnemyInfo, toggleShowEnemyCodex } from '@/events/mota'
import { getBlockKey } from "@/utils/block";
import { predictBattle } from "@/utils/battle";
import { forEachMapBlock } from "@/utils/mapBlocks";
import { isOutsidePanel } from "@/utils/modals";
import {
  PANEL,
  PANEL_BORDER,
  BUTTON_BORDER,
  BUTTON_FONT,
  TITLE_FONT,
  SECTION_FONT,
  LIST_FONT,
  DIALOG_FONT,
} from "./theme";

// 表格所有数据列共用同一套文字风格，只有「损失」列按危险程度覆盖颜色。
const CELL_STYLE = { font: SECTION_FONT, textAlign: "center", fillStyle: PANEL.text };

// 全塔单层最多 8 种怪物（1/4/5/6/8/12 层），面板高度按这一上限固定，
// 一次列完不分页。
const WIDTH = 11;
const HEIGHT = 8.6;
// enemys 图集每只怪是 2 帧待机动画（sx 0/1），与 EventBlock 的 maxTick 一致。
const ENEMY_FRAMES = 2;

// 列宽合计 10.2，配合 x=0.25 让表格左右各留约 0.4 格。
const columns = [
  {
    title: null,
    width: 1,
    height: 1,
    render({ rowIndex }) {
      return (
        <view
          image={"enemys"}
          sposition={{ sx: 0, sy: rowIndex }}
          size={{ width: 1, height: 1 }}
        ></view>
      );
    },
  },
  {
    title: "名字",
    width: 1.9,
    height: 1,
    dataIndex: "name",
    render({ rowData, column }) {
      return (
        <view
          text={rowData[column.dataIndex]}
          size={{ width: column.width, height: column.height }}
          style={CELL_STYLE}
        ></view>
      );
    },
  },
  {
    // 本层还活着的数量：同名怪可能有多只，死了的不计入。
    title: "数量",
    width: 1,
    height: 1,
    dataIndex: "count",
    render({ rowData, column }) {
      return (
        <view
          text={rowData[column.dataIndex]}
          size={{ width: column.width, height: column.height }}
          style={CELL_STYLE}
        ></view>
      );
    },
  },
  {
    title: "生命",
    width: 1.4,
    height: 1,
    dataIndex: "hp",
    render({ rowData, column }) {
      return (
        <view
          text={rowData[column.dataIndex]}
          size={{ width: column.width, height: column.height }}
          style={CELL_STYLE}
        ></view>
      );
    },
  },
  {
    title: "攻击",
    width: 1.8,
    height: 1,
    dataIndex: "atk",
    render({ rowData, column }) {
      return (
        <view
          text={rowData[column.dataIndex]}
          size={{ width: column.width, height: column.height }}
          style={CELL_STYLE}
        ></view>
      );
    },
  },
  {
    title: "防御",
    width: 1.8,
    height: 1,
    dataIndex: "def",
    render({ rowData, column }) {
      return (
        <view
          text={rowData[column.dataIndex]}
          size={{ width: column.width, height: column.height }}
          style={CELL_STYLE}
        ></view>
      );
    },
  },
  {
    title: "损失",
    width: 2.3,
    height: 1,
    dataIndex: "battleResult",
    render({ rowData, column }) {
      // checkBattle 返回 { value, danger }；danger 表示这一战会耗光当前血量。
      const result = rowData[column.dataIndex] || { value: "-", danger: false };
      const style = { ...CELL_STYLE, fillStyle: result.danger ? PANEL.danger : PANEL.text };
      return (
        <view
          text={String(result.value)}
          size={{ width: column.width, height: column.height }}
          style={style}
        ></view>
      );
    },
  },
];

// 只算纯数据，不在这里返回 JSX：本函数在 onCreate 里被普通调用，
// this 不是组件实例，JSX 编译出的 this.$createElement 会抛错。
// 战斗公式统一复用 predictBattle，避免图鉴与实际战斗各算一遍而漂移。
function checkBattle(enemy, hero) {
  const predict = predictBattle(hero, enemy);
  // 破不了防：展示「-」而非数值（能破防但耗血则照常显示）。
  if (predict.heroHit <= 0) {
    return { value: "-", danger: false };
  }
  // predict.canWin = heroHp > damage；danger 表示这一战会耗光当前血量
  return { value: predict.damage, danger: !predict.canWin };
}

export default {
  // 图鉴只展示当前地图出现的怪物：地图图块值经 mapping.dat 映射到
  // { type, name }，type==='enemys' 的才是怪物。
  // 已死亡的怪物不再列出：逐格判断该格是否还存在（未被 removeBlock 摘掉、
  // 也未被标记为已击杀），同种怪只统计仍存活的那几只。
  rebuild() {
    const { mapId, save } = this.$state;
    const map = this.$loader.getResource("maps")[mapId];
    const mapping = this.$loader.getResource("mapping");
    const spriteEnemys = this.$loader.getResource("sprites").enemys;
    const destroyed = save.mapsDestroyTerrains || {};
    const killed = save.killedMonsters || {};
    // 每只怪按「种类 + 数量」聚合：同名怪活着的算一只，死的不计。
    const names = Object.create(null);
    const alive = (x, y) => {
      const key = getBlockKey(mapId, x, y);
      return !destroyed[key] && !killed[key];
    };
    const collect = (value, x, y) => {
      if (!value) return;
      const info = mapping && mapping[value];
      if (!info || info.type !== "enemys") return;
      if (!alive(x, y)) return;
      names[info.name] = (names[info.name] || 0) + 1;
    };
    // 同格候选图块（24 层按封印状态二选一的怪）只统计当前存在的那一套
    forEachMapBlock(map, collect, this.$state);
    this.dataSource = Object.keys(names)
      .map((name) => {
        const enemy = spriteEnemys[name];
        return enemy ? { ...enemy, count: names[name] } : null;
      })
      .filter(Boolean)
      .sort((a, b) => (a.sy || 0) - (b.sy || 0))
      .map((enemy) => ({
        ...enemy,
        battleResult: checkBattle(enemy, save.hero),
      }));
    this.sourceMapId = mapId;
  },

  onCreate() {
    this.rebuild();
    // 图标帧动画：和地图上的 EventBlock 用同一套参数（2 帧、约 130ms 切一帧），
    // 图鉴里的怪物才会动。createLoop 由引擎每帧 render 驱动，面板关闭后
    // 实例被销毁，循环自然停止，不占后台开销。
    this.spriteFrames = this.createLoop(0, ENEMY_FRAMES - 1, 1, 8);
  },

  onClose(e) {
    e.cancelBubble = true;
    this.$event.emit(toggleShowEnemyInfo);
  },

  // 跳转全塔怪物图鉴：互斥面板由 toggleModal 统一关掉本层情报弹窗。
  onOpenCodex(e) {
    e.cancelBubble = true;
    this.$event.emit(toggleShowEnemyCodex);
  },

  // 面板内部点击不冒泡到遮罩
  onPanelClick(e) {
    if (e) {
      e.cancelBubble = true;
    }
    // 命中框可能落在面板外（见 isOutsidePanel 注释），按真实矩形兜底关闭
    if (isOutsidePanel(e, this.$config.screen, { width: WIDTH, height: HEIGHT })) {
      this.$event.emit("toggleShowEnemyInfo");
    }
  },

  renderSection(y, title) {
    return (
      <view position={{ x: 0.25, y }} size={{ width: WIDTH - 0.5, height: 0.5 }} bgColor={PANEL.header}>
        <view
          text={title}
          position={{ x: 0.2, y: 0 }}
          size={{ width: WIDTH - 0.9, height: 0.5 }}
          style={{ font: SECTION_FONT, textAlign: "left", fillStyle: PANEL.gold }}
        />
      </view>
    );
  },

  render() {
    // 组件实例可能被 diff 复用，换层后必须重建数据源，否则还显示上一层的怪
    if (this.sourceMapId !== this.$state.mapId) {
      this.rebuild();
    }
    const rowData = this.dataSource.map((row, i) => ({
      ...row,
      sy: row.sy != null ? row.sy : i,
    }));
    // 每帧推进一次共享帧号：表内所有图标同步呼吸，和地图上的怪物一致。
    const sx = this.spriteFrames ? this.spriteFrames() : 0;
    const tableColumns = columns.map((col) => {
      if (col.title === null) {
        return {
          ...col,
          render: ({ rowData }) => (
            <view image="enemys" sposition={{ sx, sy: rowData.sy }} size={{ width: 1, height: 1 }} />
          ),
        };
      }
      return col;
    });

    return (
      <view
        position={{
          x: this.$config.screen.width / 2,
          y: this.$config.screen.height / 2,
        }}
        size={{ width: WIDTH, height: HEIGHT }}
        align="center"
        verticalAlign="middle"
        bgColor={PANEL.panel}
        border={PANEL_BORDER}
        onClick={this.onPanelClick}
      >
        <view position={{ x: 0, y: 0 }} size={{ width: WIDTH, height: 0.95 }} bgColor={PANEL.header}>
          <view
            text="本层怪物"
            position={{ x: 0, y: 0 }}
            size={{ width: WIDTH, height: 0.95 }}
            style={{ font: TITLE_FONT, fillStyle: PANEL.gold }}
          />
          <view
            text={`${this.dataSource.length} 种`}
            // 引擎的 textAlign:right 以 position.x 为文字右边缘（向左延伸）
            position={{ x: 10.4, y: 0 }}
            size={{ width: 3, height: 0.95 }}
            style={{ font: LIST_FONT, textAlign: "right", fillStyle: PANEL.muted }}
          />
        </view>
        <view position={{ x: 0, y: 0.95 }} size={{ width: WIDTH, height: 0.04 }} bgColor={PANEL.divider} />

        {this.renderSection(1.12, "本层出没")}
        {this.dataSource.length ? (
          <view position={{ x: 0.25, y: 1.72 }}>
            <Table
              dataSource={rowData}
              columns={tableColumns}
              showHeader
              headerStep={0.65}
              rowStep={0.72}
              titleStyle={{ font: LIST_FONT, textAlign: "center", fillStyle: PANEL.gold }}
            />
          </view>
        ) : (
          <view
            text="本层没有怪物"
            position={{ x: 2.5, y: 4.0 }}
            size={{ width: 6, height: 1 }}
            style={{ font: DIALOG_FONT, textAlign: "center", fillStyle: PANEL.muted }}
          ></view>
        )}

        <view
          text="全塔怪物图鉴"
          position={{ x: 3.7, y: 7.6 }}
          size={{ width: 3.6, height: 0.7 }}
          bgColor={PANEL.goldBg}
          border={BUTTON_BORDER}
          style={{ font: BUTTON_FONT, textAlign: "center", fillStyle: PANEL.gold }}
          onClick={this.onOpenCodex}
        />
      </view>
    );
  },
};
