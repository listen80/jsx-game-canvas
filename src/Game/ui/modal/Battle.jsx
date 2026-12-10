import { clone } from "../../../Engine";
import { markBattleFailed, markBattleKilled, getOpeningDamage, describeSpecial, isInvincible } from "@/utils/battle";
import { playDefeatAnimOnBlock } from "@/utils/block";
import {
  PANEL,
  PANEL_BORDER,
  BUTTON_BORDER,
  TITLE_FONT,
  SECTION_FONT,
  LIST_FONT,
  BUTTON_FONT,
} from "@/ui/modal/theme";

const WIDTH = 11;
const HEIGHT = 11;

export default {
  onCreate () {
    this.enemy = clone(this.$state.enemy)
    this.callback = this.$state.battleCallback || null
    this.turn = false
    this.tick = 0
    this.battleMsg = null
    // 挂给键盘通路：战斗结果页支持 Esc/空格关闭结算弹窗。
    this.$state.battleRef = this

    // 特殊属性（原版24F）：战斗开始时先吃一次「战前附加伤害」（无视防御）。
    // 与 predictBattle 的预估一致——入口 startBattle 已经用含附加伤害的
    // 预估拦过打不过的怪，这里理论上不会再把勇士扣死，仍保留保底判定。
    this.enemySpecial = describeSpecial(this.enemy)
    const hero = this.$state.save.hero
    // 无敌模式：一击必杀，战前附加伤害不扣血，回合内由 calc() 直接秒杀。
    this.invincible = isInvincible(this.$state)
    this.openingDamage = this.enemySpecial && !this.invincible ? getOpeningDamage(hero, this.enemy) : 0
    if (this.openingDamage > 0) {
      hero.hp -= this.openingDamage
      if (hero.hp <= 0) {
        hero.hp = 0
        this.lose = true
        this.battleMsg = `战斗失败（${this.enemySpecial}扣血${this.openingDamage}）`
      }
    }

    // 11×11 方形面板，在 23×13 的屏幕上水平、垂直都居中
    const { width, height } = this.$config.screen;
    this.styles = {
      battle: {
        x: (width - WIDTH) / 2,
        y: (height - HEIGHT) / 2,
        width: WIDTH,
        height: HEIGHT,
      },
    }

    // 人物抽帧：怪物图集每行有 maxTick 列（怪物为 2），勇士图集 4 列，
    // sy 朝向与地图一致：0=下 1=左 2=右 3=上。战斗里勇士改为正面朝下（sy=0），
    // 和正面朝前的怪物对视更自然。createLoop 由每帧 render 推进 sx 切帧，
    // 所以战斗过程中两人会持续走动，而不是停在固定帧。
    const enemyTicks = Math.max(2, (this.enemy && this.enemy.maxTick) || 2)
    this.enemyFrames = this.createLoop(0, enemyTicks - 1, 1, 8)
    this.heroFrames = this.createLoop(0, 3, 1, 8)

    this.proprety = [
      { text: '名称', key: 'name' },
      { text: '生命', key: 'hp' },
      { text: '攻击', key: 'atk' },
      { text: '防御', key: 'def' },
      { text: '特性', key: 'specialText' },
    ]
  },

  onDestroy () {
    if (this.$state.battleRef === this) {
      this.$state.battleRef = null
    }
  },

  onClick () {
    if (this.battleMsg) {
      const callback = this.callback
      // closeBattle 会清空 battleBlockKey，先存下当前怪物所在格再关窗。
      const blockKey = this.$state.battleBlockKey
      const enemyName = this.enemy && (this.enemy.cnName || this.enemy.name)
      this.$event.emit('closeBattle')
      if (this.lose) {
        // 战败：记录这只怪，之后禁止再次攻击（避免反复送死）。
        // 血量不能只留 1：序章没有怪可刷，1 血回序章后连低层都爬不回去，
        // 会形成软锁。给一个保底血量，让玩家能重新爬楼、刷低级怪升级。
        markBattleFailed(this.$state, blockKey, enemyName)
        const hero = this.$state.save.hero
        hero.hp = Math.max(100, Math.floor((Number(hero.hp) || 0) / 2))
        this.$event.emit('message', '战斗失败，你被送回了序章')
        // 战败换层的 gotoMap 会在换层前重拍自动存档——那样开打前的快照就被
        // 覆盖成战败后的惨状。跳过这次重拍，第 4 位自动存档保持在开打前。
        this.$state.skipAutoOnce = true
        this.$event.emit('gotoMap', { mapId: 'MT0', position: { x: 6, y: 10 } })
      } else if (this.stalemate) {
        // 僵局：双方都破不了防，伤害恒为 0。允许撤退，敌人保留、事件链不推进
        this.$event.emit('message', '攻击不足，已撤退')
      } else {
        // 胜利：记击杀，供洞察图鉴判定「已死亡」；同时摘掉怪物自身格——
        // 守门怪（冥队长等）的事件链只清理门/铁框，不移除自身，不补这一步
        // 击杀后怪物会残留在地图上。普通怪的链里本就有 removeBlock(自身)，
        // markDestroyed 幂等，重复执行无害。
        markBattleKilled(this.$state, blockKey, enemyName)
        // 正常战斗：弹窗关闭后才在怪物格上播击倒动画，播完再持久化摘除；
        // 拿不到活动实例（已销毁/换层）时兜底直接摘格。
        if (blockKey && !playDefeatAnimOnBlock(this.$state, blockKey)) {
          this.$event.emit('removeBlock', blockKey)
        }
        callback && callback()
      }
    }
    return true
  },

  // 战斗结果页的「返回」按钮：阻断冒泡，避免根节点的 onClick 再结算一次
  onReturn (e) {
    e.cancelBubble = true
    this.onClick()
  },

  calc () {
    const enemy = this.enemy
    if (!enemy || this.lose || this.battleMsg) {
      return
    }
    const save = this.$state.save
    const hero = save.hero
    const tick = 3
    // 无敌模式（一击必杀）：跳过僵局判定与回合交替，第一出手直接把怪物秒掉，
    // 勇士不掉血、不吃反击；经验金币照常结算。
    if (this.invincible && enemy.hp > 0) {
      this.tick++
      if (this.tick === tick) {
        this.$sound && this.$sound.play("se", "attack.mp3");
        enemy.hp = 0
        const { exp, money } = enemy
        hero.exp += exp
        save.money += money
        if (save.stats) {
          save.stats.kills = (save.stats.kills || 0) + 1
        }
        this.battleMsg = `一击必杀！获得${money}金币，${exp}经验`
      }
      return
    }
    // 僵局检测：双方攻击都不足以破防时，原逻辑 tick 会无限空转、battleMsg 永不出现，
    // 玩家无法结束战斗。改为直接给出撤退提示，点击后退出且不推进事件链。
    if (hero.atk - enemy.def <= 0 && enemy.atk - hero.def <= 0) {
      this.stalemate = true
      this.battleMsg = '攻击不足以破防，点击撤退'
      return
    }
    if (enemy.hp > 0) {
      this.tick++
      if (this.tick === tick) {
        // 本回合有攻击动作，播挥击音（无论是否破防，出手即响）
        this.$sound && this.$sound.play("se", "attack.mp3");
        if (this.turn) {
          const atk = enemy.atk - hero.def
          if (atk > 0 && !this.invincible) {
            hero.hp -= atk
          }
          if (hero.hp <= 0) {
            hero.hp = 0
            this.lose = true
            this.battleMsg = '战斗失败'
            this.turn = !this.turn
            this.tick = 0
            return
          }
        } else {
          const atk = hero.atk - enemy.def
          if (atk > 0) {
            enemy.hp -= atk
          }
          if (enemy.hp <= 0) {
            enemy.hp = 0
            const { exp, money } = enemy
            hero.exp += exp
            save.money += money
            if (save.stats) {
              save.stats.kills = (save.stats.kills || 0) + 1
            }
            this.battleMsg = `战斗胜利，获得${money}金币，${exp}经验`
          }
        }
        this.turn = !this.turn
        this.tick = 0
      }
    }
  },

  renderProperty (data, align) {
    return this.proprety.map((item, index) => {
      let value = item.key === 'name' ? (data.cnName || data.name || '勇士') : data[item.key]
      if (item.key === 'specialText') {
        // 特性只属于怪物一侧；勇士行留空保持左右对称
        value = data === this.enemy ? this.enemySpecial : ''
      }
      return (
        <view position={{ y: index * 0.58 }} size={{ width: 4.3, height: 0.58 }} key={item.key}>
          <view
            text={item.text}
            position={{ x: 0 }}
            size={{ width: 1.8, height: 0.58 }}
            style={{ font: SECTION_FONT, textAlign: 'left', fillStyle: PANEL.muted }}
          />
          <view
            text={value}
            position={{ x: 1.8 }}
            size={{ width: 2.5, height: 0.58 }}
            style={{ font: LIST_FONT, textAlign: align, fillStyle: PANEL.gold }}
          />
        </view>
      )
    })
  },

  render () {
    this.calc()
    const enemy = this.enemy
    if (!enemy) {
      return null
    }
    const hero = this.$state.save.hero
    const s = this.styles.battle
    // 图集行序按表内键下标取（记录里不再存冗余 sy），按 enemy.id 回查行号
    const enemysTable = this.$loader.getResource("sprites").enemys || {};
    const enemyRow = enemy.id ? Math.max(0, Object.keys(enemysTable).indexOf(enemy.id)) : 0;

    return (
      <view
        // 与其他弹窗统一：深色卡片 + 金色标题栏，不再是纯黑白框
        bgColor={PANEL.panel}
        position={{ x: s.x, y: s.y }}
        size={{ width: s.width, height: s.height }}
        border={PANEL_BORDER}
        style={{ font: BUTTON_FONT }}
        onClick={this.onClick}
      >
        <view position={{ x: 0, y: 0 }} size={{ width: WIDTH, height: 0.85 }} bgColor={PANEL.header}>
          <view
            text="战 斗"
            position={{ x: 0, y: 0 }}
            size={{ width: WIDTH, height: 0.85 }}
            style={{ font: TITLE_FONT, fillStyle: PANEL.gold }}
          />
        </view>
        <view position={{ x: 0, y: 0.85 }} size={{ width: WIDTH, height: 0.04 }} bgColor={PANEL.divider} />

        {/* 人物竞技区：两人都用抽帧动画，sx 由各自 loop 每帧推进 */}
        <view
          position={{ x: 0.6, y: 1.1 }}
          size={{ width: 9.8, height: 2.5 }}
          bgColor={PANEL.stripe}
          border={BUTTON_BORDER}
        >
          <view
            image="enemys"
            position={{ x: 0.8, y: 0.1 }}
            size={{ width: 2.3, height: 2.3 }}
            sposition={{ sx: this.enemyFrames(), sy: enemyRow }}
            spixelRatio={{ swidth: 1, sheight: 1 }}
          />
          <view
            text="VS"
            position={{ x: 4.25, y: 0.75 }}
            size={{ width: 1.3, height: 1 }}
            style={{ font: TITLE_FONT, textAlign: 'center', fillStyle: PANEL.gold }}
          />
          <view
            image="Characters/hero"
            position={{ x: 6.7, y: 0.1 }}
            size={{ width: 2.3, height: 2.3 }}
            // sy=0 为朝下（正面朝向玩家），sx 0→3 交替站立/迈步
            sposition={{ sx: this.heroFrames(), sy: 0 }}
            spixelRatio={{ swidth: 1, sheight: 1 }}
          />
        </view>

        <view position={{ x: 0.6, y: 3.85 }}>
          {this.renderProperty(enemy, 'left')}
        </view>
        <view position={{ x: 6.1, y: 3.85 }}>
          {this.renderProperty(hero, 'left')}
        </view>

        <view position={{ x: 0.6, y: 7.1 }} size={{ width: 9.8, height: 0.04 }} bgColor={PANEL.line} />

        {this.battleMsg && (
          <view
            position={{ x: 0, y: 7.7 }}
            size={{ width: WIDTH, height: 0.9 }}
            style={{ font: TITLE_FONT, textAlign: 'center' }}
          >
            <view
              text={this.battleMsg}
              size={{ width: WIDTH, height: 0.9 }}
              style={{ fillStyle: this.lose ? PANEL.danger : PANEL.gold }}
            />
          </view>
        )}

        {this.battleMsg && (
          <view
            text="返 回"
            position={{ x: (WIDTH - 4) / 2, y: 9.3 }}
            size={{ width: 4, height: 0.9 }}
            bgColor={PANEL.header}
            border={BUTTON_BORDER}
            style={{ font: BUTTON_FONT, fillStyle: PANEL.text }}
            onClick={this.onReturn}
          />
        )}
      </view>
    )
  },
}

