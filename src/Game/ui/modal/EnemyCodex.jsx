import Table from '@/components/Data/Table'
import { designCenter } from '@/utils/layout'
import { toggleShowEnemyCodex } from '@/events/panel'
import { predictBattle } from '@/utils/battle'
import { isOutsidePanel } from '@/utils/modals'
import {
  PANEL,
  PANEL_BORDER,
  BUTTON_BORDER,
  ACTIVE_BORDER,
  TITLE_FONT,
  SECTION_FONT,
  LIST_FONT,
  SMALL_FONT,
} from '@/ui/modal/theme'

// 表格所有数据列共用同一套文字风格，只有「损失」列按危险程度覆盖颜色。
const CELL_STYLE = { font: SECTION_FONT, textAlign: 'center', fillStyle: PANEL.text }

const WIDTH = 11
const HEIGHT = 8.6
// 图鉴每页条数：表头 0.65 + 7 行 × 0.72，底部留一条翻页导航。
const PAGE_SIZE = 7
// 翻页动画时长（ms）：内容淡入并向翻页方向轻微滑入。
const PAGE_ANIM_MS = 180
// enemys 图集每只怪是 2 帧待机动画（sx 0/1），与 EventBlock 的 maxTick 一致。
const ENEMY_FRAMES = 2

// 列宽合计 10.5，配合 x=0.25 让表格左右各留约 0.25 格。
const columns = [
  {
    title: null,
    width: 1,
    height: 1,
    render ({ rowIndex }) {
      return (
        <view
          image={'enemys'}
          sposition={{ sx: 0, sy: rowIndex }}
          size={{ width: 1, height: 1 }}
        ></view>
      )
    },
  },
  {
    title: '名字',
    width: 1.9,
    height: 1,
    dataIndex: 'name',
    render ({ rowData, column }) {
      return (
        <view
          text={rowData[column.dataIndex]}
          size={{ width: column.width, height: column.height }}
          style={CELL_STYLE}
        ></view>
      )
    },
  },
  {
    title: '生命',
    width: 1.5,
    height: 1,
    dataIndex: 'hp',
    render ({ rowData, column }) {
      return (
        <view
          text={rowData[column.dataIndex]}
          size={{ width: column.width, height: column.height }}
          style={CELL_STYLE}
        ></view>
      )
    },
  },
  {
    title: '攻击',
    width: 1.8,
    height: 1,
    dataIndex: 'atk',
    render ({ rowData, column }) {
      return (
        <view
          text={rowData[column.dataIndex]}
          size={{ width: column.width, height: column.height }}
          style={CELL_STYLE}
        ></view>
      )
    },
  },
  {
    title: '防御',
    width: 1.8,
    height: 1,
    dataIndex: 'def',
    render ({ rowData, column }) {
      return (
        <view
          text={rowData[column.dataIndex]}
          size={{ width: column.width, height: column.height }}
          style={CELL_STYLE}
        ></view>
      )
    },
  },
  {
    title: '损失',
    width: 2.5,
    height: 1,
    dataIndex: 'battleResult',
    render ({ rowData, column }) {
      // checkBattle 返回 { value, danger }；danger 表示这一战会耗光当前血量。
      const result = rowData[column.dataIndex] || { value: '-', danger: false }
      const style = { ...CELL_STYLE, fillStyle: result.danger ? PANEL.danger : PANEL.text }
      return (
        <view
          text={String(result.value)}
          size={{ width: column.width, height: column.height }}
          style={style}
        ></view>
      )
    },
  },
]

// 只算纯数据，不在这里返回 JSX：本函数在 onCreate 里被普通调用，
// this 不是组件实例，JSX 编译出的 this.$createElement 会抛错。
// 战斗公式统一复用 predictBattle，避免图鉴与实际战斗各算一遍而漂移。
function checkBattle (enemy, hero) {
  const predict = predictBattle(hero, enemy)
  // 破不了防：展示「-」而非数值（能破防但耗血则照常显示）。
  if (predict.heroHit <= 0) {
    return { value: '-', danger: false }
  }
  // predict.canWin = heroHp > damage；danger 表示这一战会耗光当前血量
  return { value: predict.damage, danger: !predict.canWin }
}

export default {
  // 图鉴列出全塔所有怪物（不限当前层）：直接读 enemys 表全量条目，按图集行序排。
  // 损耗预估按当前勇士属性现算，升级/换层后打开都会刷新。
  rebuild () {
    const spriteEnemys = this.$loader.getResource('sprites').enemys || {}
    // 图集行序按表内键下标取（记录里不再存冗余 sy），键顺序即原图集行序。
    this.allEnemies = Object.keys(spriteEnemys).map((id, row) => ({
      ...spriteEnemys[id],
      id,
      row,
    }))
  },

  onCreate () {
    this.rebuild()
    this.page = 0
    // 翻页动画：dir 记录方向，start 记录起始时间戳；初始无需动画。
    this.pageAnim = { dir: 1, start: 0 }
    // 图标帧动画：和地图上的 EventBlock 用同一套参数（2 帧、约 130ms 切一帧），
    // 图鉴里的怪物才会动。createLoop 由引擎每帧 render 驱动，面板关闭后
    // 实例被销毁，循环自然停止，不占后台开销。
    this.spriteFrames = this.createLoop(0, ENEMY_FRAMES - 1, 1, 8)
  },

  onPager (e) {
    e.cancelBubble = true
    const dir = e.props?.pageDir
    if (!dir) {
      return
    }
    const pages = Math.max(1, Math.ceil(this.allEnemies.length / PAGE_SIZE))
    const next = Math.min(pages - 1, Math.max(0, this.page + dir))
    if (next === this.page) {
      return
    }
    this.page = next
    this.pageAnim = { dir, start: performance.now() }
  },

  onClose (e) {
    e.cancelBubble = true
    this.$event.emit(toggleShowEnemyCodex)
  },

  // 面板内部点击不冒泡到遮罩
  onPanelClick (e) {
    if (e) {
      e.cancelBubble = true
    }
    // 命中框可能落在面板外（见 isOutsidePanel 注释），按真实矩形兜底关闭
    if (isOutsidePanel(e, this.$config.screen, { width: WIDTH, height: HEIGHT })) {
      this.$event.emit('toggleShowEnemyCodex')
    }
  },

  renderSection (y, title) {
    return (
      <view position={{ x: 0.25, y }} size={{ width: WIDTH - 0.5, height: 0.5 }} bgColor={PANEL.header}>
        <view
          text={title}
          position={{ x: 0.2, y: 0 }}
          size={{ width: WIDTH - 0.9, height: 0.5 }}
          style={{ font: SECTION_FONT, textAlign: 'left', fillStyle: PANEL.gold }}
        />
      </view>
    )
  },

  render () {
    if (!this.allEnemies) {
      this.rebuild()
    }
    const { save } = this.$state
    const total = this.allEnemies.length
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
    if (this.page > pages - 1) {
      this.page = pages - 1
    }
    const start = this.page * PAGE_SIZE
    const slice = this.allEnemies.slice(start, start + PAGE_SIZE)
    const rowData = slice.map((enemy) => ({
      ...enemy,
      battleResult: checkBattle(enemy, save.hero),
    }))

    // 翻页补间：0→1 缓入，内容向翻页方向轻微滑入并淡入。
    const elapsed = this.pageAnim.start ? performance.now() - this.pageAnim.start : PAGE_ANIM_MS
    const p = Math.min(1, elapsed / PAGE_ANIM_MS)
    const ease = 1 - (1 - p) * (1 - p)
    const offset = (1 - ease) * this.pageAnim.dir * 1.1
    const alpha = 0.3 + 0.7 * ease

    // 每帧推进一次共享帧号：表内所有图标同步呼吸，和地图上的怪物一致。
    const sx = this.spriteFrames ? this.spriteFrames() : 0
    const tableColumns = columns.map((col) => {
      if (col.title === null) {
        return {
          ...col,
          render: ({ rowData }) => (
            <view image="enemys" sposition={{ sx, sy: rowData.row }} size={{ width: 1, height: 1 }} />
          ),
        }
      }
      return col
    })

    const canPrev = this.page > 0
    const canNext = this.page < pages - 1

    return (
      <view
        position={{
          x: designCenter(this).x,
          y: designCenter(this).y,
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
            text="怪物图鉴"
            position={{ x: 0, y: 0 }}
            size={{ width: WIDTH, height: 0.95 }}
            style={{ font: TITLE_FONT, fillStyle: PANEL.gold }}
          />
          <view
            text={`${total} 种`}
            // 引擎的 textAlign:right 以 position.x 为文字右边缘（向左延伸）
            position={{ x: WIDTH - 0.4, y: 0 }}
            size={{ width: 3, height: 0.95 }}
            style={{ font: LIST_FONT, textAlign: 'right', fillStyle: PANEL.muted }}
          />
        </view>
        <view position={{ x: 0, y: 0.95 }} size={{ width: WIDTH, height: 0.04 }} bgColor={PANEL.divider} />

        {this.renderSection(1.12, '全塔怪物')}
        {total
          ? (
          <view
            position={{ x: 0.25 + offset, y: 1.72 }}
            style={{ globalAlpha: alpha }}
          >
            <Table
              dataSource={rowData}
              columns={tableColumns}
              showHeader
              headerStep={0.65}
              rowStep={0.72}
              titleStyle={{ font: LIST_FONT, textAlign: 'center', fillStyle: PANEL.gold }}
            />
          </view>
            )
          : (
          <view
            text="图鉴暂无怪物"
            position={{ x: 2.5, y: 4.0 }}
            size={{ width: 6, height: 1 }}
            style={{ font: LIST_FONT, textAlign: 'center', fillStyle: PANEL.muted }}
          ></view>
            )}

        {/* 翻页导航：左右按钮 + 中间页码 */}
        <view position={{ x: 0.5, y: 7.6 }} size={{ width: WIDTH - 1, height: 0.7 }}>
          <view
            text="‹ 上一页"
            pageDir={-1}
            position={{ x: 0, y: 0.05 }}
            size={{ width: 2.6, height: 0.6 }}
            bgColor={canPrev ? PANEL.goldBg : PANEL.offBg}
            border={canPrev ? ACTIVE_BORDER : BUTTON_BORDER}
            style={{ font: SMALL_FONT, textAlign: 'center', fillStyle: canPrev ? PANEL.gold : PANEL.muted }}
            onClick={this.onPager}
          />
          <view
            text={`第 ${this.page + 1} / ${pages} 页`}
            position={{ x: 3.4, y: 0.05 }}
            size={{ width: 2.6, height: 0.6 }}
            style={{ font: LIST_FONT, textAlign: 'center', fillStyle: PANEL.muted }}
          />
          <view
            text="下一页 ›"
            pageDir={1}
            position={{ x: WIDTH - 4.1, y: 0.05 }}
            size={{ width: 2.6, height: 0.6 }}
            bgColor={canNext ? PANEL.goldBg : PANEL.offBg}
            border={canNext ? ACTIVE_BORDER : BUTTON_BORDER}
            style={{ font: SMALL_FONT, textAlign: 'center', fillStyle: canNext ? PANEL.gold : PANEL.muted }}
            onClick={this.onPager}
          />
        </view>
      </view>
    )
  },
}
