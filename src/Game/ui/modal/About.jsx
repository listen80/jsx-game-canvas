import { toggleShowAbout } from '@/events/panel'
import { designCenter } from '@/utils/layout'
import { gotoTitle } from '@/events/common'
import { rankOf } from '@/utils/rank'
import { isOutsidePanel } from '@/utils/modals'
import {
  PANEL,
  PANEL_BORDER,
  BUTTON_BORDER,
  TITLE_FONT,
  SECTION_FONT,
  BUTTON_FONT,
  DIALOG_FONT,
} from '@/ui/modal/theme'

const WIDTH = 16
const HEIGHT = 9.0

// 简介只写玩法要点，不剧透具体楼层。
const BRIEF = [
  '魔塔是一款经典策略 RPG：攀登高塔，击败怪物，收集钥匙与装备。',
  '每次战斗都会消耗生命，攻击、防御与治疗都要精打细算。',
  '「洞察」看属性与损耗，「罗盘」直达已探索的楼层。',
  '方向键移动，空格确认，Esc 关闭；数字键 1–9 打开右侧菜单。',
  '右键或 Esc/X 可整段跳过对话；4 份存档，作弊默认关闭。',
]

export default {
  getData () {
    const save = this.$state.save
    if (!save.stats) {
      save.stats = { kills: 0, steps: 0, visited: [], startedAt: Date.now() }
    }
    if (!save.stats.startedAt) {
      save.stats.startedAt = Date.now()
    }
    return save
  },

  formatTime (startedAt) {
    const total = Math.max(0, Math.floor((Date.now() - startedAt) / 1000))
    const hours = Math.floor(total / 3600)
    const minutes = Math.floor((total % 3600) / 60)
    const seconds = total % 60
    const pad = (n) => String(n).padStart(2, '0')
    return hours ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`
  },

  onClose (e) {
    e.cancelBubble = true
    this.$event.emit(toggleShowAbout)
  },

  // 面板内部点击不冒泡到遮罩
  onPanelClick (e) {
    if (e) {
      e.cancelBubble = true
    }
    // 命中框可能落在面板外（见 isOutsidePanel 注释），按真实矩形兜底关闭
    if (isOutsidePanel(e, this.$config.screen, { width: WIDTH, height: HEIGHT })) {
      this.$event.emit(toggleShowAbout)
    }
  },

  // 返回标题：弹窗清理统一交给 gotoTitle 事件处理，避免各触发点各清一遍漏掉
  onTitle (e) {
    e.cancelBubble = true
    this.$event.emit(gotoTitle)
  },

  renderSection (y, title) {
    return (
      <view position={{ x: 0.5, y }} size={{ width: WIDTH - 1, height: 0.55 }} bgColor={PANEL.header}>
        <view
          text={title}
          position={{ x: 0.25, y: 0 }}
          size={{ width: WIDTH - 1.5, height: 0.55 }}
          style={{ font: SECTION_FONT, textAlign: 'left', fillStyle: PANEL.gold }}
        />
      </view>
    )
  },

  renderBrief (y, text) {
    return (
      <view
        text={text}
        position={{ x: 0.65, y }}
        size={{ width: WIDTH - 1.3, height: 0.5 }}
        style={{ font: SECTION_FONT, textAlign: 'left', fillStyle: PANEL.text }}
      />
    )
  },

  // x 为列起点；引擎的 textAlign:right 以 position.x 为右边缘，所以右侧数值单独算坐标
  renderStat (x, y, label, value) {
    return (
      <view position={{ x, y }} size={{ width: 6.5, height: 0.58 }}>
        <view
          text={label}
          position={{ x: 0, y: 0 }}
          size={{ width: 3.2, height: 0.58 }}
          style={{ font: SECTION_FONT, textAlign: 'left', fillStyle: PANEL.text }}
        />
        <view
          text={String(value)}
          position={{ x: 6.2, y: 0 }}
          size={{ width: 3, height: 0.58 }}
          style={{ font: BUTTON_FONT, textAlign: 'right', fillStyle: PANEL.gold }}
        />
      </view>
    )
  },

  renderButton (x, text, onClick, highlight) {
    return (
      <view
        text={text}
        position={{ x, y: 7.9 }}
        size={{ width: 3.6, height: 0.85 }}
        bgColor={highlight ? PANEL.goldBg : PANEL.header}
        border={highlight ? BUTTON_BORDER : { width: 1, color: PANEL.line }}
        style={{ font: BUTTON_FONT, fillStyle: highlight ? PANEL.gold : PANEL.text }}
        onClick={onClick}
      />
    )
  },

  render () {
    const save = this.getData()
    const { stats } = save
    const visited = Array.isArray(stats.visited) ? stats.visited : []
    const totalFloors = Array.isArray(save.floors) ? save.floors.length : 27
    const rank = rankOf(stats.kills || 0)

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
        <view position={{ x: 0, y: 0 }} size={{ width: WIDTH, height: 1 }} bgColor={PANEL.header}>
          <view
            text="关于魔塔"
            position={{ x: 0, y: 0 }}
            size={{ width: WIDTH, height: 1 }}
            style={{ font: TITLE_FONT, fillStyle: PANEL.gold }}
          />
          <view
            text={rank}
            position={{ x: WIDTH - 0.4, y: 0 }}
            size={{ width: 4, height: 1 }}
            style={{ font: SECTION_FONT, textAlign: 'right', fillStyle: PANEL.muted }}
          />
        </view>
        <view position={{ x: 0, y: 1 }} size={{ width: WIDTH, height: 0.04 }} bgColor={PANEL.divider} />

        {this.renderSection(1.15, '游戏简介')}
        {BRIEF.map((line, index) => this.renderBrief(1.8 + index * 0.5, line))}

        {/* 原「角色档案」与「冒险概况」合并：只保留左侧状态栏没有的统计项 */}
        {this.renderSection(4.45, '冒险概况')}
        {this.renderStat(0.5, 5.15, '击败怪物', `${stats.kills || 0} 只`)}
        {this.renderStat(8.5, 5.15, '行走步数', `${stats.steps || 0} 步`)}
        {this.renderStat(0.5, 5.77, '探索楼层', `${visited.length}/${totalFloors} 层`)}
        {this.renderStat(8.5, 5.77, '游戏时长', this.formatTime(stats.startedAt))}

        <view
          text={`当前称号：${rank}`}
          position={{ x: 3, y: 6.6 }}
          size={{ width: WIDTH - 6, height: 0.7 }}
          style={{ font: DIALOG_FONT, textAlign: 'center', fillStyle: PANEL.gold }}
        />
        <view position={{ x: 0.5, y: 7.4 }} size={{ width: WIDTH - 1, height: 0.04 }} bgColor={PANEL.line} />

        {this.renderButton((WIDTH - 3.6) / 2, '返回标题', this.onTitle, true)}
      </view>
    )
  },
}
