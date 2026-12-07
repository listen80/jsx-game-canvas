// 无敌模式：全局设置开关。只免掉勇士受到的伤害，怪物血量、攻防判定、
// 经验金币都照常结算——避免把「无敌」误解成「一击必杀」而破坏战斗节奏。
export function isInvincible($state) {
  return !!(
    $state &&
    $state.save &&
    $state.save.settings &&
    $state.save.settings.invincible
  );
}

// 战斗失败过的怪物：按「地图格」唯一标识记录，避免玩家战败后回头反复挑战同一只怪。
// key 由 getBlockKey(mapId,x,y) 生成，与 removeBlock / mapsDestroyTerrains 保持一致。

export function isBattleFailed($state, key) {
  if (!key || !$state || !$state.save) {
    return false;
  }
  const record = $state.save.failedMonsters?.[key];
  if (!record) {
    return false;
  }
  // 战败标记不是永久的：勇士成长后应当能回去挑战。
  // 原实现永久禁打，若在 MT21 打主线 Boss 吸血鬼战败，升满级也回不去，
  // 主线 MT21→MT_END 会被彻底卡死，与「送回序章刷怪升级」的设计矛盾。
  const hero = $state.save.hero || {};
  const snap = record.hero;
  if (!snap) {
    // 旧存档没有战败时的属性快照：宽松处理，允许重试，避免历史脏数据软锁。
    delete $state.save.failedMonsters[key];
    return false;
  }
  const grew = ["atk", "def", "lv"].some(
    (k) => (Number(hero[k]) || 0) > (Number(snap[k]) || 0)
  );
  if (grew) {
    delete $state.save.failedMonsters[key];
    return false;
  }
  return true;
}

export function markBattleFailed($state, key, name) {
  if (!key || !$state || !$state.save) {
    return;
  }
  if (!$state.save.failedMonsters) {
    $state.save.failedMonsters = {};
  }
  const hero = $state.save.hero || {};
  $state.save.failedMonsters[key] = {
    name: name || "",
    at: Date.now(),
    // 记录战败时的战力快照；isBattleFailed 检测成长后自动解除禁打。
    // 只用 atk/def/lv：战败时 hp 已被扣到 0，不能作为成长基准。
    hero: {
      atk: Number(hero.atk) || 0,
      def: Number(hero.def) || 0,
      lv: Number(hero.lv) || 0,
    },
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

// 怪物特殊属性：原版《魔塔24层》的「战前附加伤害」。special 列编码 (类型,参数)：
// "22,N" → 战斗开始时固定扣 N 点生命（麻衣法师 100 / 红衣法师 300）
// "11,N" → 战斗开始时扣当前生命的 N 分之一（白衣武士 1/4、灵法师 1/3）
// 附加伤害无视防御，这就是攻略里「白衣武士和灵法师一定要血少时杀」的由来。
export function getOpeningDamage(hero, enemy) {
  const raw = String((enemy && enemy.special) ?? "");
  if (!raw) {
    return 0;
  }
  const [type, param] = raw.split(",").map((v) => Number(v));
  const heroHp = Number(hero && hero.hp) || 0;
  if (type === 22) {
    return Math.max(0, param || 0);
  }
  if (type === 11 && param > 0) {
    return Math.max(0, Math.floor(heroHp / param));
  }
  return 0;
}

// 特殊属性的人类可读描述（战斗面板/图鉴展示用）
export function describeSpecial(enemy) {
  const raw = String((enemy && enemy.special) ?? "");
  if (!raw) {
    return "";
  }
  const [type, param] = raw.split(",").map(Number);
  if (type === 22) {
    return `战前扣血${param}`;
  }
  if (type === 11 && param > 0) {
    return `战前扣血1/${param}`;
  }
  return "";
}

// 预估一场战斗的胜负与耗血。战斗规则和 Battle.calc() 一致：勇士先手、
// 双方交替出手，杀死怪物需要 N=ceil(hp/伤害) 刀，怪物只反击 N-1 次。
// 有特殊属性的怪物战斗开始时先吃一次「战前附加伤害」（无视防御），
// 总损失 = 附加伤害 + 反击伤害，两者任一吃不住都算打不过。
export function predictBattle(hero, enemy) {
  const heroHp = Number(hero?.hp) || 0;
  const heroHit = Math.max(0, (Number(hero?.atk) || 0) - (Number(enemy?.def) || 0));
  const enemyHit = Math.max(0, (Number(enemy?.atk) || 0) - (Number(hero?.def) || 0));

  const opening = getOpeningDamage(hero, enemy);
  if (heroHit <= 0) {
    // 破不了防：即使怪物也破不了防，也是僵局而非胜利，不允许进入战斗。
    return { canWin: false, heroHit, enemyHit, hits: Infinity, counter: 0, damage: opening };
  }

  const hits = Math.max(0, Math.ceil((Number(enemy?.hp) || 0) / heroHit));
  const counter = Math.max(0, hits - 1);
  const damage = opening + enemyHit * counter;
  return { canWin: heroHp > damage, heroHit, enemyHit, hits, counter, damage, opening };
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
  const invincible = isInvincible($state);
  // 无敌下伤害按 0 结算；但仍要求能破防，破不了防是僵局而不是「抗住了」。
  const damage = invincible ? 0 : predict.damage;
  const canWin = predict.canWin || (invincible && predict.heroHit > 0);
  hero.hp = Math.max(0, (Number(hero.hp) || 0) - damage);

  if (!canWin) {
    hero.hp = Math.max(1, hero.hp);
    markBattleFailed($state, blockKey, name);
    return { win: false, money: 0, exp: 0, damage };
  }

  const money = Number(enemy.money) || 0;
  const exp = Number(enemy.exp) || 0;
  hero.exp = (Number(hero.exp) || 0) + exp;
  save.money = (Number(save.money) || 0) + money;
  if (save.stats) {
    save.stats.kills = (save.stats.kills || 0) + 1;
  }
  return { win: true, money, exp, damage };
}
