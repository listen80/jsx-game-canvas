import { HUD_FONT } from '@/ui/modal/theme'
import { centeredColumnLayout, centeredRowLayout } from '@/utils/layout'

// 状态栏各条目仅取值与图标帧不同，其余布局/事件完全一致。
// 直接 gotoMap 到某层（调试/剧情跳转）时存档可能还没初始化，
// 取值保持防御性，避免状态栏读 undefined.lv 把整帧渲染打断。
const hero = (save) => (save && save.hero) || {}
const items = (save) => (save && save.items) || {}

const STATUS_ROWS = [
  { sy: 2, value: (save) => hero(save).lv || 0, describe: (v) => `等级：${v} 级` },
  { sy: 3, value: (save) => hero(save).hp || 0, describe: (v) => `当前生命：${v} 点` },
  { sy: 4, value: (save) => hero(save).atk || 0, describe: (v) => `当前攻击力：${v} 点` },
  { sy: 5, value: (save) => hero(save).def || 0, describe: (v) => `当前防御力：${v} 点` },
  // 经验用 icons 第 7 行（紫色经验星），与等级/生命/攻防图标区分开。
  { sy: 6, value: (save) => hero(save).exp || 0, describe: (v) => `当前经验：${v} 点` },
  // 金币与钥匙直接复用地图事件同款 items 精灵（钱袋/三色钥匙），
  // 不再维护 icons 图集里的重复副本。
  {
    value: (save) => (save && save.money) || 0,
    describe: (v) => `持有金币：${v} 枚`,
    item: 'moneyPocket',
  },
  {
    value: (save) => items(save).yellowKey || 0,
    describe: (v) => `持有黄钥匙：${v} 把`,
    item: 'yellowKey',
  },
  {
    value: (save) => items(save).blueKey || 0,
    describe: (v) => `持有蓝钥匙：${v} 把`,
    item: 'blueKey',
  },
  {
    value: (save) => items(save).redKey || 0,
    describe: (v) => `持有红钥匙：${v} 把`,
    item: 'redKey',
  },
]

export default {
  onCreate () {
    this.wrapProps = {
      style: { font: HUD_FONT },
    }
  },

  onClick ({ props }) {
    const { event, data } = props
    if (event) {
      this.$event.emit(event, data)
    }
  },

  render () {
    const { wrapProps, $state, $render } = this
    const { save } = $state
    const size = { width: 1, height: 1 }
    // 金币/钥匙行按 items 图集的行序（sy）取帧，与地图事件完全同源
    const itemsTable = (this.$loader.getResource('sprites') || {}).items || {}
    // 图集行序即表内键下标（记录里不再存冗余 sy）
    const itemOrder = Object.keys(itemsTable)
    const portrait = !!$render.portrait

    // 横屏：左列竖排，条目间留 0.2 格间隙，整列垂直居中。
    // 竖屏：置顶条带横排，条目均分整行宽度。
    const screen = $render.getScreenSize ? $render.getScreenSize() : this.$config.screen
    const col = centeredColumnLayout(STATUS_ROWS.length, screen.height)
    const row = centeredRowLayout(STATUS_ROWS.length, screen.width)

    return (
      <view {...wrapProps} position={portrait ? { x: 0, y: 0 } : { x: 1, y: 1 }}>
        {STATUS_ROWS.map(({ sy, item, value, describe }, index) => {
          const v = value(save)
          const itemSy = item ? (itemsTable[item] ? Math.max(0, itemOrder.indexOf(item)) : 0) : null
          const layoutPos = portrait
            ? { x: row.firstX + index * (row.slotW + row.gap), y: 2 }
            : { y: col.firstY + index * (1 + col.gap) }
          const boxW = portrait ? row.slotW - 1.05 : 2.5
          return (
            <view
              position={layoutPos}
              size={{ width: portrait ? row.slotW : 4, height: 1 }}
              event="message"
              data={describe(v)}
              onClick={this.onClick}
            >
              {itemSy != null
                ? (
                <view position={{ x: portrait ? 0.05 : 0 }} image="items" size={size} sposition={{ sy: itemSy }} />
                  )
                : (
                <view position={{ x: portrait ? 0.05 : 0 }} image="icons" size={size} sposition={{ sy }} />
                  )}
              <view
                position={{ x: portrait ? 1.0 : 1.3, y: portrait ? 0.05 : 0 }}
                size={{ height: portrait ? 0.9 : 1, width: boxW }}
                bgColor="rgba(30,37,52,0.95)"
                border={{ width: 1, color: 'rgba(255,255,255,0.32)' }}
                text={v}
                style={{ fillStyle: '#eee' }}
              ></view>
            </view>
          )
        })}
      </view>
    )
  },
}
