// 战斗失败过的怪物：按「地图格」唯一标识记录，避免玩家战败后回头反复挑战同一只怪。
// key 由 getBlockKey(mapId,x,y) 生成，与 removeBlock / mapsDestroyTerrains 保持一致。

export function isBattleFailed($state, key) {
  if (!key || !$state || !$state.save) {
    return false;
  }
  return !!$state.save.failedMonsters?.[key];
}

export function markBattleFailed($state, key, name) {
  if (!key || !$state || !$state.save) {
    return;
  }
  if (!$state.save.failedMonsters) {
    $state.save.failedMonsters = {};
  }
  $state.save.failedMonsters[key] = {
    name: name || "",
    at: Date.now(),
  };
}

export function getBattleBlockKey($state) {
  return $state?.battleBlockKey || null;
}

// 击杀记录：按「地图格」记录被击败的怪物。
// 普通地形怪击杀后会被 removeBlock 摘掉（mapsDestroyTerrains 有标记），
// 但守门怪的事件链只移除别的格（开门），自身没有标记，
// 洞察图鉴无法据此判断「已死亡」。这里单独记一份，供图鉴过滤。
export function markBattleKilled($state, key, name) {
  if (!key || !$state || !$state.save) {
    return;
  }
  if (!$state.save.killedMonsters) {
    $state.save.killedMonsters = {};
  }
  $state.save.killedMonsters[key] = {
    name: name || "",
    at: Date.now(),
  };
}

export function isBattleKilled($state, key) {
  if (!key || !$state || !$state.save) {
    return false;
  }
  return !!$state.save.killedMonsters?.[key];
}

// 预估一场战斗的胜负与耗血。战斗规则和 Battle.calc() 一致：勇士先手、
// 双方交替出手，杀死怪物需要 N=ceil(hp/伤害) 刀，怪物只反击 N-1 次。
// 打不过分两种情况：攻击破不了防（heroHit<=0），或预估掉血 >= 当前生命。
export function predictBattle(hero, enemy) {
  const heroHp = Number(hero?.hp) || 0;
  const heroHit = Math.max(0, (Number(hero?.atk) || 0) - (Number(enemy?.def) || 0));
  const enemyHit = Math.max(0, (Number(enemy?.atk) || 0) - (Number(hero?.def) || 0));

  if (heroHit <= 0) {
    // 破不了防：即使怪物也破不了防，也是僵局而非胜利，不允许进入战斗。
    return { canWin: false, heroHit, enemyHit, hits: Infinity, counter: 0, damage: 0 };
  }

  const hits = Math.max(0, Math.ceil((Number(enemy?.hp) || 0) / heroHit));
  const counter = Math.max(0, hits - 1);
  const damage = enemyHit * counter;
  return { canWin: heroHp > damage, heroHit, enemyHit, hits, counter, damage };
}

// 快速战斗结算：不弹战斗面板，直接按预估结果扣血、发经验金币、记击杀。
// 正常路径走不到 lose 分支（入口已提前拦截打不过的怪），这里保留兜底，
// 避免设置中途变化或外部直接调用时把勇士扣成负数。
export function settleBattle($state, enemy, blockKey) {
  const save = $state && $state.save;
  const hero = save && save.hero;
  if (!hero || !enemy) {
    return { win: false, money: 0, exp: 0, damage: 0 };
  }

  const name = enemy.cnName || enemy.name || "";
  const predict = predictBattle(hero, enemy);
  hero.hp = Math.max(0, (Number(hero.hp) || 0) - predict.damage);

  if (!predict.canWin) {
    hero.hp = Math.max(1, hero.hp);
    markBattleFailed($state, blockKey, name);
    return { win: false, money: 0, exp: 0, damage: predict.damage };
  }

  const money = Number(enemy.money) || 0;
  const exp = Number(enemy.exp) || 0;
  hero.exp = (Number(hero.exp) || 0) + exp;
  save.money = (Number(save.money) || 0) + money;
  if (save.stats) {
    save.stats.kills = (save.stats.kills || 0) + 1;
  }
  return { win: true, money, exp, damage: predict.damage };
}
