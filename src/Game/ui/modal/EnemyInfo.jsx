import Table from "@/components/Data/Table";
import { toggleShowEnemyInfo } from '@/events/mota'

const PAGE_SIZE = 10;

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
    width: 2.5,
    height: 1,
    dataIndex: "name",
    render({ rowData, column }) {
      return (
        <view
          text={rowData[column.dataIndex]}
          size={{ width: column.width, height: column.height }}
        ></view>
      );
    },
  },
  {
    title: "生命",
    width: 1.5,
    height: 1,
    dataIndex: "hp",
    render({ rowData, column }) {
      return (
        <view
          text={rowData[column.dataIndex]}
          size={{ width: column.width, height: column.height }}
        ></view>
      );
    },
  },
  {
    title: "攻击",
    width: 2,
    height: 1,
    dataIndex: "atk",
    render({ rowData, column }) {
      return (
        <view
          text={rowData[column.dataIndex]}
          size={{ width: column.width, height: column.height }}
        ></view>
      );
    },
  },
  {
    title: "防御",
    width: 2,
    height: 1,
    dataIndex: "def",
    render({ rowData, column }) {
      return (
        <view
          text={rowData[column.dataIndex]}
          size={{ width: column.width, height: column.height }}
        ></view>
      );
    },
  },
  {
    title: "损失",
    width: 2,
    height: 1,
    dataIndex: "battleResult",
    render({ rowData, column }) {
      // checkBattle 返回 { value, danger }；danger 表示这一战会耗光当前血量，
      // 用红色标出。render 由 Table 以 call(this) 调用，这里用 this.$createElement 是安全的。
      const result = rowData[column.dataIndex] || { value: "-", danger: false };
      const style = { textAlign: "center" };
      if (result.danger) {
        style.fillStyle = "red";
      }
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
// 红色高亮交给「损失」列的 render（Table 会用 call 绑定实例）处理。
function checkBattle(enemy, hero) {
  if (hero.atk > enemy.def) {
    if (hero.def >= enemy.atk) {
      return { value: 0, danger: false };
    }
    const atkCount = Math.floor(enemy.hp / (hero.atk - enemy.def));
    const needHp = (enemy.atk - hero.def) * atkCount;
    return { value: needHp, danger: hero.hp <= needHp };
  }
  return { value: "-", danger: false };
}

export default {
  // 图鉴只展示当前地图出现的怪物：地图图块值经 mapping.dat 映射到
  // { type, name }，type==='enemys' 的才是怪物。地形上的图块和 mapEvents
  // 里的 value 都要收集，按名字去重、按精灵图行号排序。
  rebuild() {
    const { mapId, save } = this.$state;
    const map = this.$loader.getResource("maps")[mapId];
    const mapping = this.$loader.getResource("mapping");
    const spriteEnemys = this.$loader.getResource("sprites").enemys;
    const names = Object.create(null);
    const collect = (value) => {
      if (!value) return;
      const info = mapping && mapping[value];
      if (info && info.type === "enemys") {
        names[info.name] = true;
      }
    };
    if (map) {
      (map.mapTerrains || []).forEach((row) => row.forEach(collect));
      (map.mapEvents || []).forEach((item) => collect(item.value));
    }
    this.dataSource = Object.keys(names)
      .map((name) => spriteEnemys[name])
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
  onClick() {
    this.$event.emit(toggleShowEnemyInfo)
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
        size={{ width: 11, height: 11 }}
        align="center"
        verticalAlign="middle"
        bgColor="black"
        border={{ width: 2, color: "white" }}
        onClick={this.onClick}
      >
        <view text="本层怪物" position={{ x: 3.5, y: 0.45 }} style={{ font: "20px 楷体" }}></view>
        <view
          text={`第${this.page + 1}/${max + 1}页`}
          position={{ x: 8, y: 0.45 }}
          style={{ font: "16px 楷体" }}
        ></view>
        {this.dataSource.length ? (
          <view position={{ x: 0.3, y: 1 }}>
            <Table
              dataSource={pageData}
              columns={pagedColumns}
              showHeader
              headerStep={0.65}
              rowStep={0.78}
            />
          </view>
        ) : (
          <view
            text="本层没有怪物"
            position={{ x: 3, y: 4 }}
            size={{ width: 5, height: 1 }}
            style={{ font: "20px 楷体", textAlign: "center" }}
          ></view>
        )}
        <view
          text="上一页"
          position={{ x: 2.6, y: 10 }}
          size={{ width: 3, height: 1 }}
          align="center"
          border={{ width: 1, color: "white" }}
          style={{ font: "18px 楷体" }}
          onClick={this.onPrev}
        ></view>
        <view
          text="下一页"
          position={{ x: 8.4, y: 10 }}
          size={{ width: 3, height: 1 }}
          align="center"
          border={{ width: 1, color: "white" }}
          style={{ font: "18px 楷体" }}
          onClick={this.onNext}
        ></view>
      </view>
    );
  },
};
