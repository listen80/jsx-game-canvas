export default {
  onCreate () {
    this.enemy = JSON.parse(JSON.stringify(this.$state.enemy))
    this.callback = this.$state.battleCallback || null
    this.turn = false
    this.tick = 0
    this.battleMsg = null

    this.styles = {
      battle: { x: 1, y: 1, width: 16, height: 11, fontSize: 20 },
    }
    this.loop = this.createLoop(1.5, 2, 2, 1 / 32, true)

    this.proprety = [
      { text: '名称', key: 'name' },
      { text: '生命', key: 'hp' },
      { text: '攻击', key: 'atk' },
      { text: '防御', key: 'def' },
    ]
  },

  onClick () {
    if (this.battleMsg) {
      const callback = this.callback
      if (this.lose) {
        // 战败：敌人不移除，也不继续后续事件链；血量兜底回到 1 避免负数卡死
        this.$state.save.hero.hp = Math.max(1, this.$state.save.hero.hp)
        this.$event.emit('closeBattle')
        this.$event.emit('message', '战斗失败，你被送回了序章')
        this.$event.emit('gotoMap', { mapId: 'MT0', position: { x: 6, y: 10 } })
      } else if (this.stalemate) {
        // 僵局：双方都破不了防，伤害恒为 0。允许撤退，敌人保留、事件链不推进
        this.$event.emit('closeBattle')
        this.$event.emit('message', '攻击不足，已撤退')
      } else {
        this.$event.emit('closeBattle')
        callback && callback()
      }
    }
    return true
  },

  calc () {
    const enemy = this.enemy
    if (!enemy || this.lose || this.battleMsg) {
      return
    }
    const save = this.$state.save
    const hero = save.hero
    const tick = 3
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
        if (this.turn) {
          const atk = enemy.atk - hero.def
          if (atk > 0) {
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
      const value = item.key === 'name' ? data.cnName || data.name : data[item.key]
      return (
        <view position={{ y: index }} key={item.key}>
          <view
            text={item.text}
            position={{ x: 0 }}
            size={{ width: 4, height: 1 }}
            style={{ textAlign: 'left' }}
          />
          <view
            text={value}
            position={{ x: 4 }}
            size={{ width: 4, height: 1 }}
            style={{ textAlign: align }}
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
    const y = this.loop()
    const s = this.styles.battle

    return (
      <view
        image="Battlebacks/mota.jpg"
        position={{ x: s.x, y: s.y }}
        size={{ width: s.width, height: s.height }}
        style={{ font: `${s.fontSize}px 楷体` }}
        onClick={this.onClick}
      >
        {this.battleMsg && (
          <view
            position={{ y: 8 }}
            size={{ width: 15, height: 1 }}
            style={{ font: '24px 楷体', textAlign: 'center' }}
          >
            <view text={this.battleMsg} size={{ width: 15, height: 1 }} />
            <view
              text="↓"
              position={{ x: 8, y }}
              size={{ width: 1, height: 1 }}
            />
          </view>
        )}

        <view position={{ x: 1, y: 1 }}>
          <view
            image="enemys"
            position={{ x: 1, y: 4.5 }}
            size={{ width: 2, height: 2 }}
            sposition={{ sx: 0, sy: enemy.sy }}
            spixelRatio={{ swidth: 1, sheight: 1 }}
          />
          {this.renderProperty(enemy, 'right')}
        </view>

        <view
          text="VS"
          position={{ x: 6.5, y: 2 }}
          size={{ width: 2, height: 2 }}
          style={{ font: '24px 楷体' }}
        />

        <view position={{ x: 10, y: 1 }}>
          <view
            image="Characters/hero.png"
            position={{ x: 1, y: 4.5 }}
            size={{ width: 2, height: 2 }}
            sposition={{ sx: 0, sy: 0 }}
            spixelRatio={{ swidth: 1, sheight: 1 }}
          />
          {this.renderProperty(hero, 'left')}
        </view>
      </view>
    )
  },
}
