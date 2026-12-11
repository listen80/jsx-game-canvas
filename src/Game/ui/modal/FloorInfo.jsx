import { toggleShowFloorInfo } from "@/events/panel";
import { getFloorName } from "@/utils/floorName";
import { getBlockKey } from "@/utils/block";
import { forEachMapBlock, eventVisible } from "@/utils/mapBlocks";
import { predictBattle } from "@/utils/battle";
import { isOutsidePanel } from "@/utils/modals";
import {
  PANEL,
  PANEL_BORDER,
  TITLE_FONT,
  SECTION_FONT,
  BUTTON_FONT,
  SMALL_FONT,
} from "@/ui/modal/theme";

const WIDTH = 13;
const HEIGHT = 9.3;
const ROW = 0.55;

// 剩余图块存活判定：被 removeBlock 摘掉（destroyed）或怪物已击杀（killed）都不算。
// 情报按「这一层还剩什么」算，否则清完一层仍显示一堆怪和道具。
function makeAliveChecker(mapId, save) {
  const destroyed = (save && save.mapsDestroyTerrains) || {};
  const killed = (save && save.killedMonsters) || {};
  return (x, y) => {
    const key = getBlockKey(mapId, x, y);
    return !destroyed[key] && !killed[key];
  };
}

// 把同一格的「地形 + 事件块」去重成一个值，避免地形与事件叠格时重复统计。
function collectCells(map, $state, alive) {
  const cells = new Map();
  forEachMapBlock(
    map,
    (value, x, y) => {
      if (!value) {
        return;
      }
      const key = `${x},${y}`;
      if (cells.has(key) || !alive(x, y)) {
        return;
      }
      cells.set(key, { value, x, y });
    },
    $state
  );
  return Array.from(cells.values());
}

// 道具属性 DSL 拆成可用数字：hero.atk:3 / hero.hp:200 / items.yellowKey:1
// 圣水那种 hero.hp:*2 是倍率，无法预估收益，直接跳过。
function parseItemGain(property) {
  const gain = { atk: 0, def: 0, hp: 0, yellow: 0, blue: 0, red: 0 };
  String(property || "")
    .split(";")
    .forEach((segment) => {
      const index = segment.indexOf(":");
      if (index < 0) {
        return;
      }
      const key = segment.slice(0, index).replace(/^hero\./, "");
      const value = Number(segment.slice(index + 1));
      if (!Number.isFinite(value)) {
        return;
      }
      if (key === "atk") {
        gain.atk += value;
      } else if (key === "def") {
        gain.def += value;
      } else if (key === "hp") {
        gain.hp += value;
      } else if (/yellowKey$/.test(key)) {
        gain.yellow += value;
      } else if (/blueKey$/.test(key)) {
        gain.blue += value;
      } else if (/redKey$/.test(key)) {
        gain.red += value;
      }
    });
  return gain;
}

const signed = (value, unit) => `${value > 0 ? "+" : ""}${value}${unit}`;

// 楼梯目标：从该格事件里的 loadMap 取目标层，解析成「第 N 层」。
function stairTarget(map, cell) {
  const events = (map.mapEvents || []).filter(
    (item) => item.x === cell.x && item.y === cell.y
  );
  for (const block of events) {
    const list = block.events || [];
    for (const event of list) {
      const data = event.data;
      if (event.type === "loadMap" && data && data.mapId) {
        const floor = (String(data.mapId).match(/\d+/) || [])[0];
        return floor ? `第 ${floor} 层` : data.mapId;
      }
    }
  }
  return "未开放";
}

export default {
  onClose(e) {
    e.cancelBubble = true;
    this.$event.emit(toggleShowFloorInfo);
  },

  // 面板内部点击不再冒泡到遮罩，否则点任何文字都会把面板关掉
  onPanelClick(e) {
    if (e) {
      e.cancelBubble = true;
    }
    // 命中框可能落在面板外（见 isOutsidePanel 注释），按真实矩形兜底关闭
    if (isOutsidePanel(e, this.$config.screen, { width: WIDTH, height: HEIGHT })) {
      this.$state.showFloorInfo = false;
    }
  },

  renderSection(y, title) {
    return (
      <view position={{ x: 0.5, y }} size={{ width: WIDTH - 1, height: 0.55 }} bgColor={PANEL.header}>
        <view
          text={title}
          position={{ x: 0.25, y: 0 }}
          size={{ width: WIDTH - 1.5, height: 0.55 }}
          style={{ font: SECTION_FONT, textAlign: "left", fillStyle: PANEL.gold }}
        />
      </view>
    );
  },

  renderStat(y, label, value, color) {
    return (
      <view position={{ x: 0.5, y }} size={{ width: WIDTH - 1, height: ROW }}>
        <view
          text={label}
          position={{ x: 0.25, y: 0 }}
          size={{ width: 5.4, height: ROW }}
          style={{ font: SECTION_FONT, textAlign: "left", fillStyle: PANEL.text }}
        />
        <view
          text={String(value)}
          // textAlign:right 以 position.x 为文字右边缘
          position={{ x: WIDTH - 1, y: 0 }}
          size={{ width: 6.6, height: ROW }}
          style={{ font: BUTTON_FONT, textAlign: "right", fillStyle: color || PANEL.gold }}
        />
      </view>
    );
  },

  render() {
    const { mapId, save } = this.$state;
    const map = this.$loader.getResource("maps")[mapId] || {};
    const mapping = this.$loader.getResource("mapping") || {};
    const sprites = this.$loader.getResource("sprites") || {};
    const spriteEnemys = sprites.enemys || {};
    const spriteItems = sprites.items || {};
    const hero = (save && save.hero) || {};
    const pos = (save && save.position) || {};
    const alive = makeAliveChecker(mapId, save);
    const cells = collectCells(map, this.$state, alive);

    const enemies = [];
    let itemCount = 0;
    const gain = { atk: 0, def: 0, hp: 0, yellow: 0, blue: 0, red: 0 };
    const doors = { yellow: 0, blue: 0, red: 0, steel: 0, special: 0 };
    const stairs = { up: null, down: null };

    cells.forEach((cell) => {
      const info = mapping[cell.value];
      if (!info) {
        return;
      }
      if (info.type === "enemys") {
        enemies.push(spriteEnemys[info.name]);
      } else if (info.type === "items") {
        itemCount += 1;
        const item = spriteItems[info.name] || {};
        const one = parseItemGain(item.property);
        Object.keys(gain).forEach((key) => {
          gain[key] += one[key];
        });
      } else if (info.type === "terrains" || info.type === "animates") {
        if (info.name === "yellowDoor") {
          doors.yellow += 1;
        } else if (info.name === "blueDoor") {
          doors.blue += 1;
        } else if (info.name === "redDoor") {
          doors.red += 1;
        } else if (info.name === "steelDoor") {
          doors.steel += 1;
        } else if (info.name === "specialDoor") {
          doors.special += 1;
        } else if (info.name === "upFloor") {
          stairs.up = { ...cell, target: stairTarget(map, cell) };
        } else if (info.name === "downFloor") {
          stairs.down = { ...cell, target: stairTarget(map, cell) };
        }
      }
    });

    // 被条件挡住的楼梯：块因为 when/unless 不满足而根本没渲染出来
    // （20 层上楼要先交灵之十字架），这种层如果照实写「本层无」，
    // 玩家连「这层到底有没有出口」都判断不了。这里单独捡起来标未开启。
    const lockedStairs = { up: null, down: null };
    (map.mapEvents || []).forEach((item) => {
      if (!item || eventVisible(item, this.$state)) {
        return;
      }
      const info = mapping[item.value];
      if (!info || info.type !== "terrains") {
        return;
      }
      const slot = info.name === "upFloor" ? "up" : info.name === "downFloor" ? "down" : null;
      if (!slot || lockedStairs[slot]) {
        return;
      }
      lockedStairs[slot] = {
        x: item.x,
        y: item.y,
        target: stairTarget(map, item),
        locked: true,
      };
    });

    // 清场评估：按当前属性逐只预演，打不过的单独计数，不把它的伤害算进总耗血
    let totalDamage = 0;
    let stuck = 0;
    let money = 0;
    let exp = 0;
    enemies.forEach((enemy) => {
      if (!enemy) {
        return;
      }
      money += Number(enemy.money) || 0;
      exp += Number(enemy.exp) || 0;
      const predict = predictBattle(hero, enemy);
      if (predict.canWin) {
        totalDamage += predict.damage;
      } else {
        stuck += 1;
      }
    });

    const monsterText = enemies.length
      ? `${enemies.length} 只${stuck ? ` · ${stuck} 只打不过` : ""}`
      : "已清空";
    const gainText = [
      signed(gain.atk, "攻"),
      signed(gain.def, "防"),
      signed(gain.hp, "血"),
    ]
      .filter((text) => text[0] === "+")
      .join(" ") || "无属性加成";
    const doorParts = [];
    if (doors.yellow) {
      doorParts.push(`黄${doors.yellow}`);
    }
    if (doors.blue) {
      doorParts.push(`蓝${doors.blue}`);
    }
    if (doors.red) {
      doorParts.push(`红${doors.red}`);
    }
    if (doors.steel) {
      doorParts.push(`钢${doors.steel}`);
    }
    if (doors.special) {
      doorParts.push(`花${doors.special}`);
    }
    const keyParts = [];
    if (gain.yellow) {
      keyParts.push(`黄${gain.yellow}`);
    }
    if (gain.blue) {
      keyParts.push(`蓝${gain.blue}`);
    }
    if (gain.red) {
      keyParts.push(`红${gain.red}`);
    }

    const stairText = (stair) => {
      if (!stair) {
        return "本层无";
      }
      // 上/下楼合并：先补上没有渲染出来的被锁楼梯，再统一出文案
      return stair.locked
        ? `${stair.target} · 未开启`
        : `(${stair.x}, ${stair.y}) → ${stair.target}`;
    };

    const upStair = stairs.up || lockedStairs.up;
    const downStair = stairs.down || lockedStairs.down;
    const stairColor = (stair) => (stair && stair.locked ? PANEL.off : PANEL.gold);

    return (
      <view
        position={{
          x: this.$config.screen.width / 2,
          y: this.$config.screen.height / 2,
        }}
        size={{ width: WIDTH, height: HEIGHT }}
        align="center"
        verticalAlign="middle"
        bgColor={PANEL.panel}
        border={PANEL_BORDER}
        onClick={this.onPanelClick}
      >
        <view position={{ x: 0, y: 0 }} size={{ width: WIDTH, height: 0.95 }} bgColor={PANEL.header}>
          <view
            text={getFloorName(mapId, map)}
            position={{ x: 0, y: 0 }}
            size={{ width: WIDTH, height: 0.95 }}
            style={{ font: TITLE_FONT, fillStyle: PANEL.gold }}
          />
          <view
            text={stuck ? "有硬仗" : enemies.length ? "可推进" : "已清空"}
            position={{ x: WIDTH - 0.4, y: 0 }}
            size={{ width: 3, height: 0.95 }}
            style={{
              font: SMALL_FONT,
              textAlign: "right",
              fillStyle: stuck ? PANEL.danger : PANEL.on,
            }}
          />
        </view>
        <view position={{ x: 0, y: 0.95 }} size={{ width: WIDTH, height: 0.04 }} bgColor={PANEL.divider} />

        {this.renderSection(1.05, "坐标")}
        {this.renderStat(1.6, "当前位置", Number.isFinite(pos.x) && Number.isFinite(pos.y) ? `(${pos.x}, ${pos.y})` : "–", PANEL.gold)}

        {this.renderSection(2.25, "清场评估")}
        {this.renderStat(2.8, "剩余怪物", monsterText, stuck ? PANEL.danger : PANEL.gold)}
        {this.renderStat(3.35, "预计耗血", totalDamage ? `约 ${totalDamage}` : "0")}
        {this.renderStat(3.9, "可获金币 / 经验", `${money} / ${exp}`)}

        {this.renderSection(4.55, "剩余道具")}
        {this.renderStat(5.1, "道具数量", `${itemCount} 件`)}
        {this.renderStat(5.65, "属性合计", gainText)}
        {this.renderStat(6.2, "可开出的钥匙", keyParts.length ? keyParts.join(" ") : "无")}

        {this.renderSection(6.85, "门与楼梯")}
        {this.renderStat(7.4, "剩余门", doorParts.length ? doorParts.join(" ") : "无")}
        {this.renderStat(7.95, "上楼", stairText(upStair), stairColor(upStair))}
        {this.renderStat(8.5, "下楼", stairText(downStair), stairColor(downStair))}
      </view>
    );
  },
};
