export const playSound = "playSound";

export default {
  // 地图 DSL 里的 playSound 事件把文件名放在 name 字段
  // （如 MT22 的 {"type":"playSound","name":"unlockCtrl.mp3"}），
  // 而不是 data。两种格式都兼容；默认按 se 音效目录播放。
  [playSound](data, { $state, $sound, $loader }) {
    const evt = data && typeof data === "object" ? data : null;
    const name = evt ? evt.name || evt.data || evt.file : data;
    const type = evt && evt.type && /^(bgm|se|enemy)$/.test(evt.type) ? evt.type : "se";
    if (!name || !$sound) {
      return null;
    }
    return $sound.play(type, name);
  },
};
