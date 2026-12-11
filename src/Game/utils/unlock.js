// 操作栏上三项「能力」的解锁条件。
//
// 原版魔塔里洞察和罗盘都是要靠道具的，这一版也照此办：
//   洞察 ← 圣光徽（items.book，1 层 (2,11)）
//   罗盘 ← 风之罗盘（items.compass，9 层 (1,1)）
// 商店没有道具，只认「进去过」：玩家第一次打开某间店（等于跟老板搭上话）
// 才把店名记进 save.shops，列表默认空。
//
// 三者共同点：没解锁时按钮仍然显示，点下去只弹一条提示，不打开面板。
// 提示文案收在 Data/rules.json 的 messages（lockInsight / lockCompass / lockShop）。

import { ruleText } from "@/utils/rules";

export const LOCK_MESSAGES = {
  // 取值时现查规则表：rules.json 是异步加载的，模块初始化阶段还没有内容
  get insight() {
    return ruleText("lockInsight");
  },
  get compass() {
    return ruleText("lockCompass");
  },
  get shop() {
    return ruleText("lockShop");
  },
};

// 全塔商店清单由 config.save.allShops 提供；「全图开放」下商店列表直接列出
// 全部店铺，不再要求玩家先进过某一家。

// 持有道具判定。items 里存的是数量，缺省按 0 算；
// 数量为 0 的键（用光了的药水）也视为没有。
export function hasItem($state, key) {
  const items = ($state.save && $state.save.items) || {};
  return (Number(items[key]) || 0) > 0;
}

// 「全图开放」测试开关：由设置面板控制，不再按本机/线上环境判断。
export const settingsOf = ($state) => ($state.save && $state.save.settings) || {};

export function isFreeAccess($state) {
  return settingsOf($state).freeAccess === true;
}

// 直接洞察：免圣光徽直接可用洞察。
export function isDirectInsight($state) {
  return settingsOf($state).directInsight === true;
}

// 全部商店：免门槛列出并进入所有店铺。
export function isOpenAllShops($state) {
  return settingsOf($state).openAllShops === true;
}

// 道具门槛判定。「全图开放」下罗盘免道具；「直接洞察」下圣光徽免道具。
export function hasAbility($state, key) {
  if (key === "book" && (isDirectInsight($state) || isFreeAccess($state))) {
    return true;
  }
  if (key === "compass" && isFreeAccess($state)) {
    return true;
  }
  return hasItem($state, key);
}

export function hasShops($state) {
  if (isOpenAllShops($state) || isFreeAccess($state)) {
    return true;
  }
  const shops = ($state.save && $state.save.shops) || [];
  return Array.isArray(shops) && shops.length > 0;
}

// 旧档的 visited 里可能还记着已删除的 MT24s（24 层早期拆成两张图，
// 后来合成一张）。罗盘要是列出它，点下去会加载失败，这里按 save.js 的
// 同一张表归一。
const LEGACY_FLOORS = { MT24s: "MT24" };

// 楼层排序：先按层号，23 层三条支线按 南(主线) → 东(冰) → 西(炎)。
// 非 MT 前缀的 id（旧档残留）排到最后，避免把观感交给偶然的访问顺序。
const floorOrder = (id) => {
  const matched = /^MT(\d+)([esw]?)$/.exec(id || "");
  if (!matched) {
    return [9999, 9, id || ""];
  }
  const suffix = { s: 0, e: 1, w: 2 }[matched[2]];
  return [Number(matched[1]), suffix === undefined ? 3 : suffix, ""];
};

const compareFloors = (a, b) => {
  const left = floorOrder(a);
  const right = floorOrder(b);
  for (let i = 0; i < left.length; i++) {
    if (left[i] === right[i]) {
      continue;
    }
    return left[i] < right[i] ? -1 : 1;
  }
  return 0;
};

// 罗盘可去的楼层 = 玩家实际到过的楼层。
// stats.visited 是按访问顺序追加的，跳来跳去会很乱，这里去重后按层号重排；
// 当前层兜底并入（旧档 visited 缺失时也不至于连自己在哪都列不出来）。
// 「全图开放」下传入全部楼层清单（config.save.floors），直接列出所有层。
export function visitedFloors($state, allFloorIds) {
  if (isFreeAccess($state) && Array.isArray(allFloorIds) && allFloorIds.length) {
    return allFloorIds.slice().sort(compareFloors);
  }
  const stats = ($state.save && $state.save.stats) || {};
  const list = Array.isArray(stats.visited) ? stats.visited.slice() : [];
  const current = $state.mapId || ($state.save && $state.save.mapId);
  if (current && !list.includes(current)) {
    list.push(current);
  }
  const seen = new Set();
  return list
    .map((id) => LEGACY_FLOORS[id] || id)
    .filter((id) => {
      if (typeof id !== "string" || !id || seen.has(id)) {
        return false;
      }
      seen.add(id);
      return true;
    })
    .sort(compareFloors);
}
