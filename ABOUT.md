# ABOUT：这座魔塔是怎么搭起来的

一份按维度切开的工程说明。想快速上手看第 0 节，想按「引擎 / 游戏代码 / 内容数据 / 故事」四条线理解看第 1 到 4 节，想看工具链、操作、存档、性能、缺口看第 5 到 9 节，想动手改东西直接跳第 10 节。

---

## 0. 一页速览

| 项 | 现状 |
| --- | --- |
| 工程 | `jsx-game-canvas`，纯 JavaScript + JSX，无框架、无 DOM 组件 |
| 画面 | 单张 `<canvas>`，逻辑坐标以「格」为单位，整屏 23 × 13 格，`pixelRatio = 32` |
| 源码 | `src/Game/` 56 个 `.js/.jsx`，8,650 行；引擎 19 个文件（2,399 行）已拆到 [jsx-canvas-engine](https://github.com/listen80/jsx-canvas-engine) |
| 内容 | 30 张地图 JSON、6 个商店、7 张精灵表 + 101 个单体 SVG、86 条图元映射、20 个音频、1 套字体 |
| 剧情 | 261 个事件项、154 条 talk 台词（另有 8 条 message），主线 1 到 24 层，23 层分东西南三条支线 |
| 数据体检 | `npm run check` 27 层 0 错 0 警 |
| 构建 | Rollup 单入口输出 `public/Bundle/Game.js`，`Engine` 外部化由 importmap 解析；生产 terser 压缩，开发 watch 端口 9008 |
| 远端 | `https://github.com/listen80/jsx-game-canvas.git`，分支 `master` |

一句话概括：**引擎只认「格」和「id」，所有关卡、数值、台词、图形都在 `public/` 里，改内容不用改代码。**

---

## 1. 维度一：引擎（独立仓库 [jsx-canvas-engine](https://github.com/listen80/jsx-canvas-engine)）

自研的 JSX-on-Canvas 渲染器，与魔塔无关，换任何游戏都能跑。JSX 在这里只是描述画面树的语法：Babel 把 `<view />` 编译成 `$createElement()` 调用，引擎每帧重建这棵树、做 diff、再画到 Canvas 2D。引擎源码与模块职责详见其仓库 README。

### 1.1 一帧里发生的四件事

```text
1. EventStream.calc(旧树)   浏览器事件 → 格坐标 → 在上一帧的树上命中检测 → 沿链冒泡派发
2. createNode(根, null)     调用根组件 render()，递归构造一整棵新的描述树
3. patchNode(旧树, 新树)    按 createtor + props.key 决定复用实例还是销毁重建
4. Render.render(新树)      清屏后递归绘制，子节点偏移累加，最后统一乘 pixelRatio 落笔
```

事件先用旧树派发、再用新树渲染，所以事件回调里的状态变更当帧就能看见。

### 1.2 模块职责

> 下列路径均位于引擎仓库 `jsx-canvas-engine`（`src/Engine/` 下）。

| 文件 | 职责 |
| --- | --- |
| `index.js` | 入口：能力检测、装配子系统、rAF 主循环、帧异常保护、致命错误提示 |
| `core/Node.js` | `createNode` / `patchNode`，实例复用、生命周期、组件上下文注入 |
| `core/Render.js` | 遍历节点树绘制，处理 position/size/align 累加、光照与暗角、粒子图层 |
| `core/Draw.js` | 绘制原语：bgColor、bgImage、image、text、border、lineGradient |
| `core/EventStream.js` | 指针/触摸/右键/键盘 → 格坐标，矩形命中，冒泡派发，点按识别 |
| `core/Loader.js` | 配置、图片、单体 SVG 合成图集、地图、商店、字体、音频批量加载与进度 |
| `core/EventEmitter.js` | 业务事件总线 `on/emit/off/registry`，`emit` 返回布尔供事件链判断 |
| `core/Sound.js` | 音频封装，BGM / 音效独立开关 |
| `core/Particles.js` | 轻量粒子层，格坐标，上限 200 粒，加色小方块 |
| `const/` | 字体、对齐、基础样式常量 |
| `utils/` | `http`（fetch / CSV）、`layout`（偏移换算）、`physics`（BFS）、`object`、`storage`、`string`、`type` |

### 1.3 引擎对外只开一个出口

Game 侧不从引擎深路径取东西，统一 `import { FONT_FAMILY, clone, findPath, ... } from "Engine"`，由 index.html 的 importmap 解析到引擎仓库产物。引擎升级不会牵连游戏层。

### 1.4 几个容易被忽略的引擎细节

| 细节 | 做法 |
| --- | --- |
| 矢量图集 | 单体 SVG 加载后一次性栅格化到离屏 canvas 拼成图集（`vectorRasterScale = 3`），避免每帧对 SVG 做九宫格抽帧 |
| 缺图 | 加载失败进入 3000ms 冷却，冷却期直接 reject，防止每帧一次 404；超时后允许再试 |
| 触摸点按 | 位移 ≤ 12px 且按住 ≤ 600ms 才算点击；滑动、长按不触发 |
| 合成 click | `touchend` 后浏览器补发的合成 `click`，按「< 800ms 且 ≤ 16px」识别并丢弃，避免一次点按开两次门 |
| 后台跳帧 | `document.hidden` 时整帧跳过；所有计时用绝对时间戳，回来第一帧补上 |
| 帧异常 | 同一错误只打印一次；连续 30 帧异常停循环并给出「刷新重试」浮层，不让坏状态 60fps 空转 |

---

## 2. 维度二：游戏层（`src/Game`，也就是「魔塔引擎」）

这一层把引擎的通用能力拼成魔塔：场景流、地图交互、事件 DSL、战斗、寻路、存档、键盘、弹窗。

### 2.1 场景与根组件

`Game/index.jsx` 是根组件，按状态切换场景，并挂 12 个弹窗面板（存档与读档共用 `SaveSlots` 组件）：

| 场景 | 作用 |
| --- | --- |
| `Loading` | 首屏资源进度（含字体）；纯图形：底色、双层反向旋转火星环、呼吸核心、四角金条、进度条、上升余烬，不画文字，避免字体换字后页面跳动 |
| `Movie` | 过场视频（`start.mp4`），失败可跳过 |
| `Title` | 标题页，键盘上下选、回车确认 |
| `ScrollText` | 滚动文字（序章传说 `MT_START`、结局 `MT_END`） |
| `Window` | 主游戏画面：地图 + 状态栏 + 操作栏 |

弹窗：战斗、敌人图鉴、敌人情报、罗盘、商店列表、商店、设置、存档槽、读档槽、关于、本层情报、随身物品、物品图鉴。

### 2.2 一次点击到一次事件的时序

```text
点击图块 / 空地
  → Floor.interactBlock(或 onClickx) 做 BFS 寻路
  → updateTween 逐格补间（smoothstep，步速取 settings.stepMs）
  → 落格后 pendingInteract 才调 EventBlock.onZhuangji()
  → 按图元类型分派：敌人开战 / 道具拾取或改属性 / 门扣钥匙 / 楼梯换层 / NPC 对话
```

先走到位、后触发，所以「点怪物」不会隔空开打。事件链返回 `false` 时主角退回交互起点（打不过的怪、没钥匙的门、封印未解的花形门）。

### 2.3 事件 DSL

地图 JSON 的 `events` 是一个数组，每项 `{ type, data }`，支持嵌套分支：

| 字段 | 语义 |
| --- | --- |
| `type` | 事件名，与 `events/*.js` 注册的处理器同名 |
| `data` | 参数，字符串 / 数组 / 对象都行 |
| `if` | `condition` + `yes` / `no`（`false` 等价于 `no`），条件串走 `checkSaveByStr` |
| `when` | 条件满足才让这一格「存在」 |
| `unless` | 条件满足就让这一格「消失」 |

常用事件：`talk`、`message`、`setSaveByStr`、`checkSaveByStr`、`getItems`、`enemy`、`battle`、`loadMap`、`removeBlock`、`removeMapBlock`、`removeSelf`、`requireFlag`、`openShop`、`playSound`、`gotoTitle`、`closeBattle`。

条件串是紧凑写法，例如：

- `flags.mt18Stair:-1` → 标记 ≥ 1（已置位）
- `items.pickaxe:-1` → 背包里有锄头
- `items.wand0:-1&items.wand1:-1&items.wand2:-1` → 三把灵杖齐备（与关系）
- `timeLimit:3600` → 开局至今不超过 3600 秒（伪字段，不落存档，读档无法规避）

属性变更同样是字符串：`hero.atk:3`、`items.yellowKey:1;blueKey:1`、`hero.hp:*4/3;atk:*4/3;def:*4/3`。

### 2.4 战斗

| 环节 | 规则 |
| --- | --- |
| 开打前预判 | `predictBattle()` 预估耗血；破不了防或预计掉血 ≥ 当前生命直接拦下，不进战斗 |
| 面板 | 11 × 11 格居中，双方按 `createLoop` 抽帧走动 |
| 回合 | 交替出手，伤害 `max(攻 - 防, 0)`，节奏每 3 tick 一拍 |
| 无敌模式 | 一击必杀，勇士不掉血，经验金币照常结算 |
| 快速战斗 | 不弹面板，结算后立刻在地图上播击倒动画 |
| 战败 | 血量折半（最低 100），送回序章，该怪物写入 `failedMonsters` 并灰显，禁止再次挑战 |
| 击倒动画 | 520ms：怪物格喷两波红橙粒子，身体下沉 0.14 格并淡出，红色 × 由小放大后淡出，播完摘格 |

### 2.5 寻路与通行判定

- `utils/physics` 四方向 BFS，返回带朝向的路径；`Floor` 沿路径逐格补间。
- `findPathTo()` 把楼梯格、实心交互块（NPC、守门 Boss、钥匙门/钢门/花形门）当障碍，目标格本身放行，所以点楼梯、点 NPC 会走到位再触发。
- 实心规则来自 `public/Data/rules.json` 的 `terrains.<name>.solid`，代码不点名具体图元。
- 暗墙（`darkWall`）外观同空地，首次撞上揭示为黄墙并永久记录；单向箭头只能沿箭头方向进。

### 2.6 键盘与交互

| 键 | 作用 |
| --- | --- |
| ↑ ↓ ← → | 逐格移动（已去掉 WASD 映射），标题页用上下选菜单 |
| Enter / 空格 / J | 朝面前一格交互；标题页确认；弹窗内确认当前项 |
| Esc / X | 关最上层弹窗；战斗结果页等价「返回」；对话中跳过整段；无弹窗时 Esc 打开「关于」 |
| 数字 1 到 9 | 右侧操作栏快捷键，依次是「魔塔 / 本层 / 洞察 / 罗盘 / 商店 / 物品 / 读档 / 存档 / 设置」 |
| 右键 / 长按 | 仅在设置里打开作弊模式后生效：瞬移到该格，不寻路、不计步数，落格照常触发事件 |

`Ctrl / Cmd / Alt` 组合键不拦，输入框聚焦与输入法组合中的按键也不抢。

### 2.7 状态与存档

- 单一状态源 `$state.save`，模板来自 `config.json` 的 `save`；读档时与模板合并，旧存档缺字段自动补齐。
- 4 个槽位，第 4 位是自动存档，在战斗、开门、换层等不可逆操作前快照；存档卡片内嵌 `Floor` 按存档数据实时渲染地图，不再抓 canvas 缩略图。
- 写槽位同时写 `localStorage.game` 当「最近存档」镜像，标题页「继续」优先读镜像。
- 战败换层时用 `skipAutoOnce` 跳过重拍，保住开打前的快照。

---

## 3. 维度三：内容数据（JSON、SVG、音频、字体）

全部在 `public/` 下；入口 HTML 在仓库根目录，通过 `<base href="public/">` 把相对资源请求解析到这里。`public/` 也是唯一的「关卡数据库」。

### 3.1 目录与体量

| 目录 | 内容 | 数量 |
| --- | --- | --- |
| `Maps/` | 楼层地图、过场、结局 | 30 |
| `Shops/` | 商店 | 6 |
| `Data/` | `mapping.dat` 图元映射、`rules.json` 交互规则与文案 | 2 |
| `Sprite/` | 7 张精灵表 JSON + 101 个单体 SVG | 108 |
| `Image/` | 主角、地面、蓝墙 | 3 |
| `Sound/` | BGM 5、怪物叫声 4、音效 11 | 20 |
| `Movies/` | 开场视频 | 1 |
| `Fonts/` | 站酷快乐体完整 TTF | 1 |
| `Bundle/` | Rollup 产物（Engine / Game JS，sourcemap 不入库） | 2 |

### 3.2 地图

30 个文件 = 27 层（含序章 `MT0`）+ 开场传说 `MT_START` + 过场 `MT_MOVIE` + 结局 `MT_END`。楼层顺序写在 `config.save.floors`，罗盘和楼层列表都从这里取。

单张地图结构：

```jsonc
{
  "name": "第18层", "width": 11, "height": 11, "bgm": "area3.mp3",
  "mapTerrains": [ /* 11×11 数字矩阵，0 是空地 */ ],
  "mapEvents":  [ /* 叠加在地图上的交互点 */ ],
  "hints":      [ /* 踩格提示，带 6 秒冷却 */ ],
  "onEnter":    [ /* 进层自动播放的事件，不用踩格 */ ]
}
```

23 层是一条主线分三岔：`MT23w`（西，炎之灵杖在 (5,6)）、`MT23e`（东，冰之灵杖在 (7,6)）、`MT23s`（南，花形门在 (6,7)）。三杖齐备才推得开南边那扇门。

### 3.3 图元映射

`Data/mapping.dat` 是 CSV，首行 `id,type,name`，之后 86 行把数字 ID 映射到图集类别与名称。示例：

| id | type | name | 含义 |
| --- | --- | --- | --- |
| 1 | terrains | yellowWall | 黄墙 |
| 3 | terrains | rubble | 塌方路面 |
| 4 / 5 | terrains | upFloor / downFloor | 上楼 / 下楼楼梯 |
| 6 | terrains | darkWall | 暗墙（无图，撞上揭示） |
| 11 / 12 | terrains | specialWall / sealedFloor | 特殊墙 / 封印楼梯 |
| 100 / 101 / 102 | items | yellowKey / blueKey / redKey | 三色钥匙 |
| 116 | items | pickaxe | 锄头 |
| 122 / 123 / 124 | items | wand0 / wand1 / wand2 | 冰 / 炎 / 心 之灵杖 |
| 303 / 302 / 307 | npcs | fairy / thief / princess | 仙子 / 小偷 / 公主 |
| 400 / 401 | boss | magicDragon / octopus | 魔龙 / 血影 |

### 3.4 精灵与 SVG

7 类精灵表，共 98 条记录：

| 表 | 条数 | 说明 |
| --- | --- | --- |
| animates | 13 | 开门、门户、四向传送门、四网等动画 |
| boss | 2 | 魔龙、血影，一帧占 3×3 格 |
| enemys | 31 | 从绿头怪到冥灵魔王 |
| icons | 12 | 罗盘、书签、钥匙图标等 |
| items | 25 | 钥匙、宝石、血瓶、剑盾、灵杖 |
| npcs | 8 | 仙子、公主、小偷、商人、小孩、骑士、步兵等 |
| terrains | 7 | 墙、门、楼梯、塌方路面、特殊墙、封印楼梯等 |

图集行序就是表内键的下标（0 起），JSON 里不再存冗余 `sy`；加载时把同目录的单体 SVG 按 `spriteLayout`（`cell` 32，boss 96）合成一张 3 倍栅格化的离屏图集。所有美术都是矢量 SVG 手绘，改颜色改形状直接编辑文件。

### 3.5 规则与文案集中在 JSON

`Data/rules.json` 管三件事：`blockNames`（图元中文名）、`messages`（27 条提示模板，占位符 `{name}` `{key}` `{damage}` 等）、`terrains`（每种地形的 `solid`、`keyItem`、`blockedMessage`）。想改「前面是塌方路面，无法通过」这句话，改 JSON 即可，不用碰代码。

### 3.6 数值来源

- 主角初始：`lv 1 / hp 1000 / atk 10 / def 10`，三把钥匙各 0。
- 怪物数值在 `Sprite/enemys.json`，道具效果在 `Sprite/items.json` 的 `property`（`type=update` 的道具直接改属性）。
- 商店在 `Shops/*.json`：`need` 与 `effect` 两个属性串，六个店分别是 3/11 层金币商人、5/13 层经验老人、5/12 层钥匙小孩。

---

## 4. 维度四：故事

### 4.1 世界观与开场

`MT_START` 用一段唱片式滚动文字立传：西方小国、黑影劫走公主、国王昭告以王位相让、三十一天无人生还、只漂回一条空船、船上的人一个字也说不出。落点是「故事从那座孤岛开始」。按钮写「去救公主」。

### 4.2 人物线

| 角色 | 出现位置 | 作用 |
| --- | --- | --- |
| 仙子 | 序章 (5,9)、22 层 (7,3) | 开局送三把钥匙并点明三件宝物位置；回收十字架加三分之一的攻防血；验心之灵杖；22 层用三杖解封 |
| 公主 | 18 层 (6,5) | 守着一段「数人」的独白，替勇士解开压着十九层阶梯的石板 |
| 小偷杰克 | 4 层 (6,1) | 首次对话开 2 层的门；持锄头再来，跨层修通 18 层塌方路面 |
| 冥灵魔王 | 21 层 (6,2) | 主线反派，败后视限时给不给心之灵杖，两条台词分支气质完全不同 |
| 魔龙 | 24 层 (6,4) | 封印未解时的形态，接触只弹提示，不进入战斗，永远打不过 |
| 血影 | 24 层 (6,4) | 封印解开后的真身，唯一可击败的终局 Boss |

配角与商业角色：金币商人（3、11 层）、经验老人（5、13 层）、钥匙小孩（5、12 层）、武师与舞娘（15 层，用经验/金币换攻防）、被打包救出的武师与舞娘（2 层，脱困后各送一份力气）。

### 4.3 主线节点

1. 序章醒来，仙子交代三件宝物：剑在三层、盾在五层、十字架在七层。
2. 拿十字架回序章交仙子，攻防血各加三分之一，21 层封印随之而解。
3. 18 层被塌方路面挡在公主之外，去 4 层找小偷，持锄头修路。
4. 对话公主，十九层阶梯出现，同时留下「我数你回来」的伏笔。
5. 21 层战冥灵魔王：限时内胜出拿心之灵杖，超时只有一段落幕独白。
6. 22 层仙子处三杖齐备则解封，花形门开启。
7. 23 层东西两支线各藏一把灵杖（西侧炎之杖、东侧冰之杖），补齐才推得开南边的花形门。
8. 24 层：封印解了才见血影，打不过的魔龙只给一句「碰不得」。
9. `MT_END` 收束：公主在台阶上等着，仙子开最后一扇门，孤岛沉海，国王让位。

### 4.4 两条能接的路

| 路线 | 条件 | 走向 |
| --- | --- | --- |
| 正线 | 3600 秒内击败冥灵魔王 | 拿到心之灵杖，22 层解封，23 层补杖，24 层战血影，进 `MT_END` |
| 超时 | 超过 3600 秒 | 魔王一段独白（二十年没出过那道门），随后同样进 `MT_END` |

结局只有一个，不做双结局：魔龙永远打不过，接触只弹提示「封印没有解除，它的力量一分未损」。这是硬约束，不要在数据里另开分支。

### 4.5 写作约束

- 对话里不用破折号。
- 不新增结局、不擅自加剧情分支。
- 台词放在地图 JSON 的 `talk.data` 数组里，一句一行，带说话人前缀（`公主：`）或括号旁白（`（她把钥匙递过来。）`）。
- 台词总量 154 条（talk），事件项 261 个，全部可以在地图 JSON 里逐条改。

---

## 5. 维度五：工具链与质量保障

| 命令 | 做什么 |
| --- | --- |
| `npm start` | Rollup watch + 本地服务，端口 9008，带 sourcemap |
| `npm run build` | 生产构建，terser 压缩，输出 `public/Bundle/` |
| `npm run check` | 数据体检：27 层地图、事件类型、条件后缀、音效/商店/图集 id 一致性 |
| `npm run lint` | ESLint（standard 风格 + Babel parser） |

`scripts/check-data.js` 的价值在于**它从源码里反向收集已注册的事件名**，而不是维护一份手写白名单，所以代码里加了新事件、地图里写错名字，体检当场报错。它还校验：`rubble` 类地形在没被 `removeMapBlock` 拆掉时必须不可通，`solid` 地形是否真的堵路，地图引用是否成环。

---

## 6. 维度六：操作与快捷键

见 2.6 的键位表。补充三点：

- 移动端与桌面端在引擎层收敛为同一个 `onClick`，交互组件只写一套 handler。
- 窄屏（≤ 575px）用 CSS 把画布旋转 90°，指针坐标换算会随之交换并翻转轴。
- 对话期间地图冻结，空格/回车翻页，Esc 跳过整段。

---

## 7. 维度七：存档与快照

| 机制 | 说明 |
| --- | --- |
| 槽位 | 4 个，第 4 位自动存档 |
| 自动存档时机 | 战斗开始前、开门前、换层后 |
| 卡片预览 | 内嵌 `Floor` 按存档数据实时渲染地图，不再抓 canvas 缩略图 |
| 镜像 | 每次写槽位同步写「最近存档」，保证「继续」按钮高亮与可点一致 |
| 导入导出 | 存档可导出为 JSON 文件、再导入回槽位 |

---

## 8. 维度八：性能

| 手段 | 目的 |
| --- | --- |
| 静态格 vnode 缓存 | 150 多格的 JSX 结构每帧一样，直接复用，避免 GC 尖峰 |
| 击倒/开门动画按档量化进 cacheKey | 动画期每档重画一次，静止后命中缓存 |
| SVG 一次栅格化 | 避免每帧对矢量图做九宫格抽帧（实测帧耗时 1.4ms → 17ms 的坑） |
| 后台跳帧 | 切到后台不重建整棵树 |
| 渐变缓存 | 光照/暗角径向渐变按参数复用 |
| 帧异常节流 | 同错只打一次日志，连续 30 帧异常停循环 |

---

## 9. 维度九：文档体系与已知缺口

已有文档：`README.md`（总览与改哪儿索引）、`PROCESS.md`（现状一页纸）、`docs/地图生成指南.md`（字段与 DSL）、`docs/静态资源使用.md`（资源清单）、`docs/地图审查报告.md`（体检结论）、`docs/开发日志与进度.md` 与逐日 `变更说明`。

已知缺口（`mapping.dat` 有 id、`public/Sprite` 里没有对应 SVG）：

| id | 图元 | 现状 |
| --- | --- | --- |
| 6 | terrains/darkWall | 故意无图：隐形墙，撞上揭示为黄墙 |

单向箭头（`arrowUp / Down / Left / Right`）未进 `mapping.dat`，由代码用 ↑ ↓ ← → 字形兜底。

---

## 10. 想改哪儿

| 想改什么 | 去哪里 |
| --- | --- |
| 屏幕、初始属性、楼层表、资源清单 | `public/config.json` |
| 某一层的墙、道具、怪物、门 | `public/Maps/MT*.json` 的 `mapTerrains` |
| 剧情、台词、分支、开关标记 | `public/Maps/MT*.json` 的 `mapEvents` |
| 撞墙/撞门的提示文案 | `public/Data/rules.json` 的 `messages` 与 `terrains` |
| 图元编号 | `public/Data/mapping.dat` |
| 新增道具 / 怪物 / 像素画 | `public/Sprite/*.json` + `public/Sprite/<type>/*.svg` |
| 商店价格与兑换 | `public/Shops/*.json` |
| 新楼层 | 加 `Maps/MT*.json`，把 ID 写进 `config.save.floors` |
| 战斗规则、预判、快速战斗 | `src/Game/ui/modal/Battle.jsx`、`src/Game/utils/battle.js` |
| 地图交互与事件分派 | `src/Game/ui/event/EventBlock.jsx` |
| 走位补间、点击寻路、落格触发 | `src/Game/ui/scene/Window/components/Floor.jsx` |
| 事件处理器 | `src/Game/events/*.js` |
| 界面配色与字号 | `src/Game/ui/modal/theme.js` |
| 键盘与快捷键 | `src/Game/utils/keyboard.js` |
| 渲染、输入、加载 | 引擎仓库 [jsx-canvas-engine](https://github.com/listen80/jsx-canvas-engine)：`core/{Render,Draw,EventStream,Loader}.js` |

---

本文由当前代码与数据实测整理：游戏层源码 56 文件 8,650 行、地图 30 张、精灵 98 条、事件 261 项、台词 154 条、`npm run check` 27 层 0 错 0 警；引擎另见 jsx-canvas-engine 仓库。
