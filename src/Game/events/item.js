import { setSaveByStr } from "@/utils/save";

const getItems = "getItems";
const getItem = "getItem";

// 拾取反馈：在主角脚边喷一小簇金色粒子，纯视觉不影响数值。
const sparkle = ($state, $render) => {
  const pos = $state && $state.save && $state.save.position;
  if (pos && $render && $render.particles) {
    $render.particles.emit(pos.x, pos.y, { count: 10, color: "#ffd54a", speed: 1.4 });
  }
};

// 缺省/非法数量按 1 处理，但显式 0 必须保留（Number(0) || 1 会错误地给成 1）。
const toCount = (count) => {
  if (count === undefined || count === null || count === "") {
    return 1;
  }
  const n = Number(count);
  return Number.isFinite(n) ? n : 1;
};

// 拾取音效统一在这里发：items.json 里 type=special 的（圣光徽、十字架、罗盘、
// 锄头、圣水、三把灵杖）是稀有的关键道具，用 constants.mp3；
// 其余普通/成长类（钥匙、药水、剑盾、宝石）用 item.mp3。
// 面板开关不再发音效，constants.mp3 只属于特殊道具。
const playPickupSound = ($loader, $sound, names) => {
  if (!$sound) {
    return;
  }
  const table = ($loader && $loader.getResource && $loader.getResource("sprites")) || {};
  const items = table.items || {};
  const special = names.some((name) => items[name] && items[name].type === "special");
  $sound.play("se", special ? "constants.mp3" : "item.mp3");
};

const namesOf = (data) => {
  if (data && typeof data === "object" && !Array.isArray(data)) {
    return Object.keys(data);
  }
  return data ? [data] : [];
};

// special 类道具也可能带 property（原版圣水：当前生命翻倍）。
// update 类在 EventBlock 里已按 property 生效，这里只补 special，
// 否则同一次拾取会结算两遍。
const applySpecialProperty = ($state, $loader, names) => {
  const table = ($loader && $loader.getResource && $loader.getResource("sprites")) || {};
  const items = table.items || {};
  names.forEach((name) => {
    const item = items[name];
    if (item && item.type === "special" && item.property) {
      setSaveByStr($state, item.property);
    }
  });
};

export default {
  // 支持两种数据格式：
  //   { yellowKey: 1, blueKey: 2 }  （地图 DSL，MT0 仙子用这种）
  //   ["redKey", "redKey"] / { array: [...] }
  [getItems](dataList, mixin, next) {
    const { $state, $render, $loader, $sound } = mixin;
    if (dataList && !Array.isArray(dataList) && !dataList.array) {
      sparkle($state, $render);
      const items = $state.save.items || ($state.save.items = {});
      const names = Object.keys(dataList);
      Object.entries(dataList).forEach(([name, count]) => {
        items[name] = (items[name] || 0) + toCount(count);
      });
      applySpecialProperty($state, $loader, names);
      playPickupSound($loader, $sound, names);
    } else {
      const list = (dataList && dataList.array) || dataList || [];
      list.forEach((item) => this.emit(getItem, item));
    }
    next && next();
  },

  // data 可以是字符串（道具名），也可以是 { 名称: 数量 } 单键对象
  [getItem](data, { $state, $render, $loader, $sound }, next) {
    sparkle($state, $render);
    const items = $state.save.items || ($state.save.items = {});
    if (data && typeof data === "object" && !Array.isArray(data)) {
      Object.entries(data).forEach(([name, count]) => {
        items[name] = (items[name] || 0) + toCount(count);
      });
    } else {
      items[data] = (items[data] || 0) + 1;
    }
    playPickupSound($loader, $sound, namesOf(data));
    applySpecialProperty($state, $loader, namesOf(data));
    next && next();
  },
};
