import Table from "@/components/Data/Table";
import { toggleShowEnemyInfo } from '@/events/mota'
import { getBlockKey } from "@/utils/block";
import {
  PANEL,
  PANEL_BORDER,
  BUTTON_BORDER,
  TITLE_FONT,
  SECTION_FONT,
  BUTTON_FONT,
  LIST_FONT,
  DIALOG_FONT,
} from "./theme";

// 表格所有数据列共用同一套文字风格，只有「损失」列按危险程度覆盖颜色。
const CELL_STYLE = { font: SECTION_FONT, textAlign: "center", fillStyle: PANEL.text };

const PAGE_SIZE = 10;
const WIDTH = 11;
const HEIGHT = 11;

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
function checkBattle(enemy, hero) {
  if (hero.atk > enemy.def) {
    if (hero.def >= enemy.atk) {
      return { value: 0, danger: false };
    }
    // 战斗是勇士先手、交替出手：杀死怪物需要 N=ceil(hp/dmg) 刀，
    // 但最后一刀落下时战斗已结束，怪物只反击 N-1 次。
    // 原用 floor 在 hp 被 dmg 整除时会多算一次反击，把能打的怪误标成致命。
    const hits = Math.ceil(enemy.hp / (hero.atk - enemy.def));
    const counterCount = Math.max(0, hits - 1);
    const needHp = (enemy.atk - hero.def) * counterCount;
    return { value: needHp, danger: hero.hp <= needHp };
  }
  return { value: "-", danger: false };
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
    if (map) {
      (map.mapTerrains || []).forEach((row, y) =>
        row.forEach((value, x) => collect(value, x, y))
      );
      (map.mapEvents || []).forEach((item) => collect(item.value, item.x, item.y));
    }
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
    this.page = 0;
  },

  onCreate() {
    this.rebuild();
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

  onClose(e) {
    e.cancelBubble = true;
    this.$event.emit(toggleShowEnemyInfo);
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

  renderButton(x, text, onClick, highlight) {
    return (
      <view
        text={text}
        position={{ x, y: 9.72 }}
        size={{ width: 2.8, height: 0.78 }}
        bgColor={PANEL.header}
        border={BUTTON_BORDER}
        style={{ font: BUTTON_FONT, fillStyle: highlight ? PANEL.gold : PANEL.text }}
        onClick={onClick}
      />
    );
  },

  render() {
    // 组件实例可能被 diff 复用，换层后必须重建数据源，否则还显示上一层的怪
    if (this.sourceMapId !== this.$state.mapId) {
      this.rebuild();
    }
    const start = this.page * PAGE_SIZE;
    const pageData = this.dataSource.slice(start, start + PAGE_SIZE).map((row, i) => ({
      ...row,
      sy: row.sy != null ? row.sy : start + i,
    }));
    const max = Math.max(0, Math.ceil(this.dataSource.length / PAGE_SIZE) - 1);
    const pagedColumns = columns.map((col) => {
      if (col.title === null) {
        return {
          ...col,
          render: ({ rowData }) => (
            <view image="enemys" sposition={{ sx: 0, sy: rowData.sy }} size={{ width: 1, height: 1 }} />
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
      >
        <view position={{ x: 0, y: 0 }} size={{ width: WIDTH, height: 0.95 }} bgColor={PANEL.header}>
          <view
            text="本层怪物"
            position={{ x: 0, y: 0 }}
            size={{ width: WIDTH, height: 0.95 }}
            style={{ font: TITLE_FONT, fillStyle: PANEL.gold }}
          />
          <view
            text={`第${this.page + 1}/${max + 1}页`}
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
              dataSource={pageData}
              columns={pagedColumns}
              showHeader
              headerStep={0.65}
              rowStep={0.72}
              titleStyle={{ font: LIST_FONT, textAlign: "center", fillStyle: PANEL.gold }}
            />
          </view>
        ) : (
          <view
            text="本层没有怪物"
            position={{ x: 2.5, y: 4.5 }}
            size={{ width: 6, height: 1 }}
            style={{ font: DIALOG_FONT, textAlign: "center", fillStyle: PANEL.muted }}
          ></view>
        )}

        {this.renderButton(0.5, "上一页", this.onPrev, false)}
        {this.renderButton(4.1, "返 回", this.onClose, true)}
        {this.renderButton(7.7, "下一页", this.onNext, false)}
      </view>
    );
  },
};
