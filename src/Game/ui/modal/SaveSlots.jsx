import {
  PANEL,
  PANEL_BORDER,
  BUTTON_BORDER,
  TITLE_FONT,
  SECTION_FONT,
  BUTTON_FONT,
  SMALL_FONT,
  MINI_FONT,
} from '@/ui/modal/theme'
import { designCenter } from '@/utils/layout'
import { listSlots, exportSave, importSave, AUTO_SLOT_INDEX, SLOT_COUNT } from '@/utils/save'
import { getFloorName } from '@/utils/floorName'
import { isOutsidePanel } from '@/utils/modals'
import openImportDialog from '@/utils/importDialog'
import { renderSavePreview, previewFingerprint } from '@/utils/savePreview'

// 存档 / 读档共用一个弹窗：走马灯一次只展示当前选中的槽位，左右箭头切换，
// 避免四个卡片连同图片同时渲染造成卡顿。每个槽位：标题 + 时间 + 四行数值。
const WIDTH = 18.4
const CARD_W = 13.2
const CARD_H = 3.6
const CARD_X = 2.6
const CARD_Y = 1.7
const ARROW_W = 1.6
const ARROW_H = 1.6
const ARROW_Y = 2.5
// 卡片内统一左/右内边距；标题与数值列共用 PAD_X，时间贴右边距对齐。
const PAD_X = 0.5
const TIME_W = 3.2
// 左侧实时地图缩略图（正方，避免整层被拉伸变形），数值列在其右侧。
const THUMB_X = PAD_X
const THUMB_Y = 1.2
const THUMB_W = 2.0
const THUMB_H = 2.0
const STATS_X = 3.0
const ROW_GAP = 0.5

export default {
  onCreate () {
    this.currentIndex = 0
    // 内存内的离屏地图预览缓存：{ [index]: { fp, ready } }，不写入存档 / 本地存储。
    this.previewCache = Object.create(null)
  },

  isSaveMode () {
    return this.props.mode === 'save'
  },

  onClose (e) {
    if (e) {
      e.cancelBubble = true
    }
    this.$event.emit(this.isSaveMode() ? 'toggleSaveSlots' : 'toggleLoadSlots')
  },

  onPanelClick (e) {
    if (e) {
      e.cancelBubble = true
    }
    if (isOutsidePanel(e, this.$config.screen, this.panelSize)) {
      const { mode } = this.props
      this.$state[mode === 'save' ? 'showSaveSlots' : 'showLoadSlots'] = false
    }
  },

  slots () {
    return listSlots()
  },

  // 左右切换槽位，越界回绕。
  shift (dir) {
    this.currentIndex = (this.currentIndex + dir + SLOT_COUNT) % SLOT_COUNT
  },

  onPrev (e) {
    e.cancelBubble = true
    this.shift(-1)
  },

  onNext (e) {
    e.cancelBubble = true
    this.shift(1)
  },

  onPrimary (e) {
    e.cancelBubble = true
    this.$event.emit(this.isSaveMode() ? 'saveToSlot' : 'loadFromSlot', this.currentIndex)
  },

  // 导出：镜像 + 槽位打包成 JSON。优先下载文件；浏览器限制下载时提示失败。
  onExport (e) {
    e.cancelBubble = true
    const json = JSON.stringify(exportSave())
    const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')
    try {
      const blob = new Blob([json], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `game-save-${stamp}.json`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 3000)
      this.$event.emit('message', '存档已导出为 JSON 文件')
    } catch (error) {
      this.$event.emit('message', '导出失败（浏览器限制了下载）')
    }
  },

  // 导入：打开 DOM 粘贴框，确认后校验并写入镜像与槽位
  onImport (e) {
    e.cancelBubble = true
    openImportDialog({
      onConfirm: (data) => {
        const error = importSave(data)
        if (error) {
          this.$sound && this.$sound.play('se', 'sell.mp3')
          this.$event.emit('message', `导入失败：${error}`)
          return
        }
        this.$sound && this.$sound.play('se', 'load.mp3')
        this.$event.emit('message', '导入成功（读档界面可查看槽位）')
      },
    })
  },

  // 卡片首行只放得下 11 个字（13px 字体、8.5 格宽），完整年月日会顶出卡片，
  // 所以这里用紧凑格式：今年只显示「月-日 时:分」。
  formatTime (timestamp) {
    if (!timestamp) {
      return ''
    }
    const d = new Date(timestamp)
    const pad = (n) => String(n).padStart(2, '0')
    const md = `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
    return d.getFullYear() === new Date().getFullYear()
      ? md
      : `${String(d.getFullYear()).slice(2)}/${md}`
  },

  floorName (mapId) {
    const maps = this.$loader.getResource('maps') || {}
    return getFloorName(mapId, maps[mapId])
  },

  // 按存档快照实时栅格化所在楼层为离屏小图，注册进图片表供缩略图取用。
  // 图集未就绪返回 null 待下一帧重试；指纹不变则复用缓存，不重复栅格化。
  ensurePreview (index, save) {
    if (!save) {
      return null
    }
    const key = `savePreview${index}`
    const fp = previewFingerprint(save)
    const cached = this.previewCache[index]
    if (cached && cached.fp === fp && cached.ready) {
      return key
    }
    const canvas = renderSavePreview(this.$loader, save, 16)
    if (!canvas) {
      this.previewCache[index] = { fp, ready: false }
      return null
    }
    const images = this.$loader.getResource('image') || {}
    images[key] = canvas
    this.previewCache[index] = { fp, ready: true }
    return key
  },

  renderLine (x, y, width, text, color = PANEL.text, font = SECTION_FONT, height = 0.44) {
    return (
      <view
        text={text}
        position={{ x, y }}
        size={{ width, height }}
        style={{ font, textAlign: 'left', fillStyle: color }}
      />
    )
  },

  // 右侧四行数值：楼层 / 等级 / 金币 / 经验。
  renderStats (data, hero) {
    return (
      <>
        {this.renderLine(STATS_X, 1.15, 9.5, `楼层\u3000${this.floorName(data.mapId)}`)}
        {this.renderLine(STATS_X, 1.77, 9.5, `等级\u3000${hero.lv || 0}`)}
        {this.renderLine(STATS_X, 2.39, 9.5, `金币\u3000${data.money || 0}`)}
        {this.renderLine(STATS_X, 3.01, 9.5, `经验\u3000${hero.exp || 0}`)}
      </>
    )
  },

  renderCard (slot, index) {
    const data = slot && slot.save
    const hero = (data && data.hero) || {}
    const isAuto = index === AUTO_SLOT_INDEX
    const title = isAuto ? '自动存档' : `存档 ${index + 1}`
    const previewKey = slot ? this.ensurePreview(index, data) : null

    return (
      <view
        position={{ x: CARD_X, y: CARD_Y }}
        size={{ width: CARD_W, height: CARD_H }}
        bgColor={slot ? PANEL.stripe : PANEL.emptyBg}
        border={BUTTON_BORDER}
      >
        {this.renderLine(PAD_X, 0.3, 4.0, title, isAuto ? PANEL.muted : PANEL.gold, BUTTON_FONT, 0.5)}
        {slot
          ? (
          <view
            text={this.formatTime(slot.savedAt)}
            position={{ x: CARD_W - TIME_W - PAD_X, y: 0.3 }}
            size={{ width: TIME_W, height: 0.5 }}
            style={{ font: MINI_FONT, fillStyle: PANEL.muted, textAlign: 'right' }}
          />
            )
          : null}

        {slot
          ? (
          <>
            <view
              position={{ x: THUMB_X, y: THUMB_Y }}
              size={{ width: THUMB_W, height: THUMB_H }}
              bgColor={PANEL.emptyBg}
              border={BUTTON_BORDER}
            >
              {previewKey
                ? (
                <view
                  image={previewKey}
                  position={{ x: 0, y: 0 }}
                  size={{ width: THUMB_W, height: THUMB_H }}
                />
                  )
                : null}
            </view>
            {this.renderStats(data, hero)}
          </>
            )
          : (
          <view
            text={isAuto ? '暂无自动存档' : '空存档 · 点击下方按钮保存'}
            position={{ x: 0, y: 1.5 }}
            size={{ width: CARD_W, height: 0.5 }}
            style={{ font: SMALL_FONT, fillStyle: PANEL.muted, textAlign: 'center' }}
          />
            )}
      </view>
    )
  },

  renderArrow (dir, x, label) {
    return (
      <view
        position={{ x, y: ARROW_Y }}
        size={{ width: ARROW_W, height: ARROW_H }}
        bgColor={PANEL.header}
        border={BUTTON_BORDER}
        onClick={dir < 0 ? this.onPrev : this.onNext}
      >
        <view
          text={label}
          position={{ x: 0, y: 0 }}
          size={{ width: ARROW_W, height: ARROW_H }}
          style={{ font: BUTTON_FONT, fillStyle: PANEL.gold, textAlign: 'center' }}
        />
      </view>
    )
  },

  render () {
    const width = WIDTH
    const height = CARD_Y + CARD_H + ROW_GAP + 1.2
    // 供 onPanelClick 复算面板矩形（见 isOutsidePanel 注释）
    this.panelSize = { width, height }
    const mode = this.isSaveMode() ? 'save' : 'load'
    const slots = this.slots()
    const slot = slots[this.currentIndex]
    const isAuto = this.currentIndex === AUTO_SLOT_INDEX

    const primaryText = this.isSaveMode()
      ? (isAuto ? '自动存档不可覆盖' : slot ? '覆盖保存' : '保存到此位')
      : (slot ? '读取此位' : '空存档')
    const hint =
      mode === 'save'
        ? '左右切换存档位，点击按钮保存当前进度（第 4 位为自动存档）'
        : '左右切换存档位，点击按钮读取进度'

    return (
      <view
        align="center"
        verticalAlign="middle"
        position={{
          x: designCenter(this).x,
          y: designCenter(this).y,
        }}
        size={{ width, height }}
        bgColor={PANEL.panel}
        border={PANEL_BORDER}
        onClick={this.onPanelClick}
      >
        <view position={{ x: 0, y: 0 }} size={{ width, height: 0.95 }} bgColor={PANEL.header}>
          <view
            text={mode === 'save' ? '存档' : '读档'}
            position={{ x: 0, y: 0 }}
            size={{ width, height: 0.95 }}
            style={{ font: TITLE_FONT, fillStyle: PANEL.gold }}
          />
          <view
            text="导出"
            position={{ x: 0.3, y: 0.225 }}
            size={{ width: 2.4, height: 0.5 }}
            bgColor={PANEL.panel}
            border={BUTTON_BORDER}
            style={{ font: SMALL_FONT, fillStyle: PANEL.text, textAlign: 'center' }}
            onClick={this.onExport}
          />
          <view
            text="导入"
            position={{ x: 3.0, y: 0.225 }}
            size={{ width: 2.4, height: 0.5 }}
            bgColor={PANEL.panel}
            border={BUTTON_BORDER}
            style={{ font: SMALL_FONT, fillStyle: PANEL.text, textAlign: 'center' }}
            onClick={this.onImport}
          />
        </view>
        <view position={{ x: 0, y: 0.95 }} size={{ width, height: 0.04 }} bgColor={PANEL.divider} />
        {this.renderLine(0.6, 1.08, 17, hint, PANEL.muted, SMALL_FONT, 0.4)}

        {this.renderArrow(-1, 0.6, '◀')}
        {this.renderCard(slot, this.currentIndex)}
        {this.renderArrow(1, WIDTH - ARROW_W - 0.6, '▶')}

        {/* 进度指示：当前位 / 总位数 */}
        <view
          text={`${this.currentIndex + 1} / ${SLOT_COUNT}`}
          position={{ x: CARD_X, y: CARD_Y + CARD_H + 0.12 }}
          size={{ width: CARD_W, height: 0.4 }}
          style={{ font: MINI_FONT, fillStyle: PANEL.muted, textAlign: 'center' }}
        />

        {/* 底部主操作按钮：水平居中 */}
        <view
          text={primaryText}
          position={{ x: (width - 6.0) / 2, y: height - 0.95 }}
          size={{ width: 6.0, height: 0.7 }}
          bgColor={PANEL.goldBg}
          border={BUTTON_BORDER}
          style={{ font: BUTTON_FONT, fillStyle: PANEL.text, textAlign: 'center' }}
          onClick={this.onPrimary}
        />
      </view>
    )
  },
}
