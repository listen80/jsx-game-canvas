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
