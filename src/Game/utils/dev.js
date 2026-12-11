// 设置默认模板叠加。所有作弊/便利开关默认关闭，由玩家在设置面板主动开启；
// 这里只做模板直通，保留入口以便将来需要给默认值集中调参。
export function settingsDefaults(base) {
  return Object.assign({}, base || {});
}
