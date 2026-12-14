import { HUD_FONT, HUD_FONT_SM } from '@/ui/modal/theme'
import { getFloorName } from '@/utils/floorName'
import { centeredColumnLayout } from '@/utils/layout'

export default {
  onCreate () {
    this.wrapProps = {
      position: { x: 18, y: 1 },
      style: { font: HUD_FONT },
      // 保留空 handler：该 view 需占据命中区域，删掉会改变点击分发
      onClick () {},
    }
  },

  onClick ({ props }) {
    const { event, data } = props
    if (event) {
      this.$event.emit(event, data)
    }
  },

  render () {
    const { mapId } = this.$state
    const map = this.$loader.getResource('maps')[mapId]
    // 楼层名统一走 floorName（23 层三条支线用「炎 / 心」而不是「东 / 西」）
    const floorName = getFloorName(mapId, map)
    const rowProperty = [
      {
        // 游戏标题：点击打开「关于魔塔」弹窗（简介 + 冒险概况 + 返回标题）
        text: this.$config.title,
        sposition: { sy: 0 },
        event: 'toggleShowAbout',
      },
      {
        // 当前楼层名：点击打开「本层情报」弹窗。MT23e/s/w 都叫「第23层·X」，
        // 比普通层名长，用 fontSize 字段给文字区单独设小字号，避免溢出右栏。
        text: floorName,
        fontSize: floorName.length > 4 ? HUD_FONT_SM : HUD_FONT,
        sposition: { sy: 1 },
        event: 'toggleShowFloorInfo',
      },
      {
        // 怪物图鉴入口：文案改为「洞察」，更贴合"查看情报"的意思。
        // 图标直接用 items 图集的圣光徽（book），和地图上拾取的那件道具同一帧，
        // icons 图集里重复画的老圣光徽（inspect）已删除，行序随之前移。
        text: '洞察',
        itemName: 'book',
        event: 'toggleShowEnemyInfo',
      },
      {
        // 罗盘：图标直接用 items 图集的风之罗盘（9 层道具），
        // 与地图拾取的道具同帧；icons 图集里的雪花罗盘已删除。
        text: '罗盘',
        itemName: 'compass',
        event: 'toggleShowCompass',
      },
      {
        text: '商店',
        sposition: { sy: 7 },
        event: 'toggleShowShopList',
      },
      {
        text: '物品',
        sposition: { sy: 11 },
        event: 'toggleShowInventory',
      },
      {
        text: '读档',
        sposition: { sy: 9 },
        event: 'toggleLoadSlots',
      },
      {
        text: '存档',
        sposition: { sy: 8 },
        event: 'toggleSaveSlots',
      },
      {
        text: '设置',
        sposition: { sy: 10 },
        event: 'toggleShowConfig',
      },
    ]
    const size = { width: 1, height: 1 }
    // 罗盘行用 items 图集的风之罗盘帧，与地图道具同源
    const itemsTable = (this.$loader.getResource('sprites') || {}).items || {}
    // 图集行序即表内键下标（记录里不再存冗余 sy）
    const itemOrder = Object.keys(itemsTable)

    // 与状态栏一致：条目间留 0.2 格间隙，整列在可用高度内垂直居中。
    const { gap, firstY } = centeredColumnLayout(
      rowProperty.length,
      this.$config.screen.height,
    )

    return (
      <view {...this.wrapProps}>
        {rowProperty.map(({ sposition, itemName, text, event, data, fontSize }, index) => {
          const itemSy = itemName
            ? (itemsTable[itemName] ? Math.max(0, itemOrder.indexOf(itemName)) : 0)
            : null
          return (
            <view
              position={{ y: firstY + index * (1 + gap) }}
              size={{ width: 4, height: 1 }}
              event={event}
              data={data}
              onClick={this.onClick}
            >
              {itemSy != null
                ? (
                <icon position={{ x: 0 }} image="items" size={size} sposition={{ sy: itemSy }} />
                  )
                : (
                <icon position={{ x: 0 }} image="icons" size={size} sposition={sposition} />
                  )}
              <view
                position={{ x: 1.3 }}
                size={{ height: 1, width: 2.5 }}
                style={{
                  font: fontSize || HUD_FONT,
                  fillStyle: '#eee',
                  textAlign: 'center',
                }}
                bgColor="rgba(30,37,52,0.95)"
                border={{ width: 1, color: 'rgba(255,255,255,0.32)' }}
              >
                {text}
              </view>
            </view>
          )
        })}
      </view>
    )
  },
}
