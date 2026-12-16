import FPS from '@/ui/helper/FPS' // Fps显示

import Msg from '@/ui/helper/Msg' // 全局弹出消息
import Talk from '@/ui/helper/Talk' // 人物对话

import Loading from '@/ui/scene/Loading' // Loading界面
import Title from '@/ui/scene/Title' // 游戏选择界面
import ScrollText from '@/ui/scene/ScrollText' // 滚动文字 过场界面
import Movie from '@/ui/scene/Movie' // 过场电影
import Window from '@/ui/scene/Window' // Map 游戏地图

import Modal from '@/components/Layout/Modal' // Modal

import ShopList from '@/ui/modal/ShopList' // 商店列表
import Compass from '@/ui/modal/Compass' // 楼层跳转
import Shop from '@/ui/modal/Shop' // 商店
import Battle from '@/ui/modal/Battle' // 战斗画面
import EnemyInfo from '@/ui/modal/EnemyInfo' // 敌人信息
import Config from '@/ui/modal/Config' // 配置信息
import SaveSlots from '@/ui/modal/SaveSlots' // 存档 / 读档（4 槽位：3 手动 + 1 自动）
import About from '@/ui/modal/About' // 关于魔塔（简介 + 冒险概况）
import FloorInfo from '@/ui/modal/FloorInfo' // 本层情报（点地图名）
import Inventory from '@/ui/modal/Inventory' // 随身物品（宝石/武器/盾牌/道具）
import EnemyCodex from '@/ui/modal/EnemyCodex' // 全塔怪物图鉴（从洞察进入）
import ItemCodex from '@/ui/modal/ItemCodex' // 全量物品图鉴（从随身物品进入）

import commonEvent from '@/events/common' // 全局事件
import soundEvent from '@/events/sound' // 全局声音事件
import panelEvent from '@/events/panel' // 面板开关事件
import itemEvent from '@/events/item' // 道具拾取（getItem/getItems）
import { handleKeyDown } from '@/utils/keyboard' // 键盘操作（方向键/Esc），走引擎 onKeyDown 派发
import { installRules } from '@/utils/rules' // 图元交互规则表（Data/rules.json）

export default {
  onCreate () {
    this.$event.registry(commonEvent, panelEvent, soundEvent, itemEvent)

    // 图元交互规则（撞击提示文案、哪些块实心、钥匙叫什么）全部放在
    // Data/rules.json，加载完成后自动接替代码内置兜底；文件缺失或解析失败
    // 时继续用兜底，游戏行为与旧版一致。
    this.$loader.loadJSON('rules').then(installRules).catch(() => {})

    // 地图图块注册表：EventBlock 挂载/销毁时登记，供点按交互复用事件逻辑
    this.$state.blockRegistry = Object.create(null)
    this.$event.on('registerBlock', ({ key, block }) => {
      this.$state.blockRegistry[key] = block
    })
    this.$event.on('unregisterBlock', (key) => {
      delete this.$state.blockRegistry[key]
    })
  },

  // 引擎把 keydown 派发到根 view，这里统一分派游戏语义；不再单独挂 window。
  onKeyDown (e) {
    handleKeyDown(e, this)
  },

  renderWindow () {
    const { $state } = this
    const { mapId } = $state
    const map = this.$loader.getResource('maps')[mapId]
    if (map) {
      const { text, movie, video } = map
      if (text) {
        return <ScrollText />
      } else if (movie || video) {
        return <Movie />
      } else {
        // key 带递增 epoch：换层（包括同层重进）时强制重建 Window→Floor 子树，
        // 否则 diff 复用实例，Floor.onCreate 不重跑，mapJSON/mapTerrainsData 停留在上一层。
        return <Window key={`${mapId}:${$state.mapEpoch || 0}`} />
      }
    } else {
      return <Title />
    }
  },

  renderModal () {
    const { $state } = this
    const {
      shopId,
      showShopList,
      showEnemyInfo,
      showCompass,
      showBattle,
      showConfig,
      showSaveSlots,
      showLoadSlots,
      showAbout,
      showFloorInfo,
      showInventory,
      showEnemyCodex,
      showItemCodex,
    } = $state || {}
    return (
      <>
        <Modal
          show={showEnemyInfo}
          onClose={() => ($state.showEnemyInfo = false)}
        >
          <EnemyInfo />
        </Modal>

        <Modal
          show={showEnemyCodex}
          onClose={() => ($state.showEnemyCodex = false)}
        >
          <EnemyCodex />
        </Modal>

        <Modal show={showCompass} onClose={() => ($state.showCompass = false)}>
          <Compass />
        </Modal>

        <Modal show={showShopList} onClose={() => ($state.showShopList = false)}>
          <ShopList />
        </Modal>

        <Modal show={shopId} onClose={() => this.$event.emit('closeShop')}>
          <Shop shopId={shopId} />
        </Modal>

        <Modal show={showConfig} onClose={() => ($state.showConfig = false)}>
          <Config />
        </Modal>

        <Modal show={showBattle}>
          <Battle />
        </Modal>

        <Modal show={showSaveSlots} onClose={() => ($state.showSaveSlots = false)}>
          <SaveSlots mode="save" />
        </Modal>
        <Modal show={showLoadSlots} onClose={() => ($state.showLoadSlots = false)}>
          <SaveSlots mode="load" />
        </Modal>

        <Modal show={showAbout} onClose={() => ($state.showAbout = false)}>
          <About />
        </Modal>

        <Modal show={showFloorInfo} onClose={() => ($state.showFloorInfo = false)}>
          <FloorInfo />
        </Modal>

        <Modal show={showInventory} onClose={() => ($state.showInventory = false)}>
          <Inventory />
        </Modal>

        <Modal show={showItemCodex} onClose={() => ($state.showItemCodex = false)}>
          <ItemCodex />
        </Modal>
      </>
    )
  },

  render () {
    const { $loader, $config } = this
    // 根 view 承接引擎派发的 onKeyDown；同时作为整屏命中区的兜底，
    // 子节点仍会后访问覆盖命中，不影响原有点击。
    const screen = this.$render.getScreenSize
      ? this.$render.getScreenSize()
      : $config.screen
    const rootProps = {
      size: { width: screen.width, height: screen.height },
      onKeyDown: (e) => this.onKeyDown(e),
    }
    if ($loader.getLoading()) {
      this.$render.light = null
      return <view {...rootProps}><Loading /></view>
    }
    const { $state } = this
    const map = $state.mapId && $loader.getResource('maps')[$state.mapId]
    const pos = $state.save && $state.save.position
    const view = $state.heroView || pos
    // 光照跟随主角：x/y 是地图格坐标（和 Hero 同一套），偏移由绘制点
    // （Floor 地图容器）自己叠加，这里不再传。没有地图（标题/过场/加载）
    // 或没有地图容器时置 null，暗角只属于地图层。
    this.$render.light = map && view
      ? {
          x: view.x,
          y: view.y,
          radius: 4,
          darkness: 0.42,
        }
      : null
    return (
      <view {...rootProps}>
        {this.renderWindow()}
        {/* 对话盒在屏幕底部 y=8~12，必须排在 Modal 之前渲染：
            EventStream 取最后命中的节点，若 Talk 在后，它会盖住弹窗
            底部的「返回」按钮（绝对 y≈10~12），导致弹窗关不掉。 */}
        <Talk />
        {this.renderModal()}
        <Msg />
        <FPS />
      </view>
    )
  },
}
