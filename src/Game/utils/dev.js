// 设置默认模板叠加。原先本机环境会默认打开作弊/全图开放，现已改为全部
// 默认关闭、由玩家在设置面板主动开启；这里只做模板直通，保留入口以便
// 将来需要给默认值集中调参。
export function settingsDefaults(base) {
  return Object.assign({}, base || {});
}
