// 开发模式：本机（localhost / 127.0.0.1 / ::1）默认开启，线上域名关闭。
// 也可用 ?dev=1 强制开启、?dev=0 强制关闭，便于在任意环境演示或回归。
//
// 目前 dev 模式放开三项原版门槛：
//   1. 洞察无需圣光徽；
//   2. 罗盘无需风之罗盘，且列出全部楼层（不只到过的）；
//   3. 作弊传送（右键瞬移）默认开启——注意是"默认"，玩家在设置里主动关掉后仍尊重其选择。

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export function isDev() {
  if (typeof window === "undefined" || !window.location) {
    return false;
  }
  let flag = null;
  try {
    flag = new URLSearchParams(window.location.search).get("dev");
  } catch (error) {
    flag = null;
  }
  if (flag === "1") {
    return true;
  }
  if (flag === "0") {
    return false;
  }
  try {
    return LOCAL_HOSTS.has((window.location.hostname || "").toLowerCase());
  } catch (error) {
    return false;
  }
}

// 给 settings 默认模板叠加 dev 默认值。config.json 里 cheatMode 显式为 false，
// 所以必须在模板层改，事后补 undefined 不会触发。存过的用户偏好仍优先。
export function settingsDefaults(base) {
  const defaults = Object.assign({}, base || {});
  if (isDev()) {
    defaults.cheatMode = true;
  }
  return defaults;
}
