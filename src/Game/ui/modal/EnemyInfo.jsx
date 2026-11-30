import Table from "@/components/Data/Table";
import { transform } from "@/transform";
import { toggleShowEnemyInfo } from '@/events/mota'
import Grid from "@/components/Grid/Grid";

const PAGE_SIZE = 10;

const columns = [
  {
    title: null,
    width: 1,
    height: 1.2,
    render({ rowIndex }) {
      return (
        <view
          image={"enemys"}
          // position={{ x, y }}
          sposition={{ sx: 0, sy: rowIndex }}
          size={{ width: 1, height: 1 }}
          // bgColor={"yellow"}
          // border={{ width: 3 }}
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
          // bgColor={"red"}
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
          // bgColor={"#ccc"}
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
          // bgColor={"#abc"}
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
          // bgColor={"#eee"}
        ></view>
      );
    },
  },
  {
    title: "损失",
    width: 2,
    height: 0.7,
    dataIndex: "battleResult",
    render({ rowData, column }) {
      return (
        <view
          text={rowData[column.dataIndex]}
          size={{ width: column.width, height: column.height }}
        ></view>
      );
    },
  },
];

function checkBattle(enemy, hero) {
  if (hero.atk > enemy.def) {
    if (hero.def >= enemy.atk) {
      return 0;
    } else {
      const atkCount = Math.floor(enemy.hp / (hero.atk - enemy.def));
      const needHp = (enemy.atk - hero.def) * atkCount;
      return hero.hp > needHp ? (
        needHp
      ) : (
        <view style={{ fillStyle: "red", height: 1 }}>{needHp}</view>
      );
    }
  } else {
    return "-";
  }
}

export default {
  onCreate() {
    const hero = this.$state.save.hero;
    this.dataSource = Object.values(
      this.$loader.getResource("sprites").enemys
    ).map((enemy) => ({
      ...enemy,
      battleResult: checkBattle(enemy, hero),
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
    this.$event.emit(toggleShowEnemyInfo)
  },
  render() {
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
        <view text="怪物图鉴" position={{ x: 3.5, y: 0.45 }} style={{ font: "20px 楷体" }}></view>
        <view
          text={`第${this.page + 1}/${max + 1}页`}
          position={{ x: 8, y: 0.45 }}
          style={{ font: "16px 楷体" }}
        ></view>
        <view position={{ x: 0.3, y: 1 }}>
          <Table dataSource={pageData} columns={pagedColumns} rowStep={0.82} />
        </view>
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
