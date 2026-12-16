# jsx-game-canvas（JSX 版魔塔）

用**自研的 JSX-on-Canvas 渲染器**实现的网页版《魔塔》（Magic Tower）。

整个游戏画面只有一张 `<canvas>`：没有 React、Vue，也没有 DOM 组件。JSX 在这里只是「描述画面树」的语法——Babel 把 `<view />` 编译成 `createNode()` 调用，自研 Engine 每帧重建并 diff 这棵树，再交给 Canvas 2D 画出来。

地图、剧情、道具、商店、图元映射全部是 `public/` 下的静态数据，引擎侧只认识 `id` 和字符串 DSL，新增楼层不需要改代码。

## 进入游戏

**[▶ 点这里进入游戏（`./public/`）](./public/)**

`public/` 就是完整的静态站点根目录，里面已经有构建产物。注意：在 GitHub 网页里点这个链接打开的是**目录列表**，不是运行中的游戏；想在浏览器里直接开玩，两种方式任选：

- 把仓库的 **GitHub Pages** 指向 `main` 分支的 `/public` 目录，之后访问 Pages 地址即可；
- 或者本地跑 `yarn start`，打开 http://localhost:9008 。

## 1. 快速开始

```bash
npm install    # 或 yarn install
npm start      # 开发模式，http://localhost:9008
npm run build  # 生产构建，输出到 public/Bundle/
npm run lint   # 代码风格检查
npm run lint:fix # 自动修复可修的风格问题
npm run check  # 27 层地图数据体检
```

脚本对 yarn / npm 通用：`yarn start` / `yarn build` / `yarn lint` 等价于上面的 `npm` 命令。

- **代码风格基线是 `eslint-config-standard`**（语句尾分号、单引号、2 空格缩进、多行末尾逗号），配置在 `.eslintrc.js`，忽略项在 `.eslintignore`（`public/` 构建产物不进检查）。`.editorconfig` 与 `.prettierrc` 已对齐同一套规则，避免保存时格式来回翻转。

- **必须通过 HTTP 访问**。`src/Engine/index.js` 的 `checkRunTime()` 只拒绝 `file:` 协议，其余按 `fetch / Promise / requestAnimationFrame / Canvas 2D` 能力检测（不依赖 `navigator.userAgentData`，Firefox / Safari 也能运行）；直接双击 `public/index.html` 会弹窗报错。
- `npm start` 使用 `rollup-plugin-serve`，以 `public/` 为静态根目录。
- `public/Bundle/` 里提交了生产构建产物（`Engine.js`、`Game.js`，terser 压缩、不带 sourcemap），因此 `public/` 可以直接当静态站点托管；克隆后如需重打包再跑 `npm run build`。
- 入口是 `public/index.html`：先用 importmap 把裸说明符 `Engine` 映射到独立编译的引擎产物，再挂载游戏。

```html
<script type="importmap">
  {
    "imports": { "Engine": "./Bundle/Engine.js" }
  }
</script>
<script type="module">
  import Engine from "./Bundle/Engine.js";
  import GameApp from "./Bundle/Game.js";
  window.game = new Engine(GameApp);
</script>
```

- 构建为 Rollup 多入口：`Engine` 和 `Game` 分别打包。`Engine` 在 Rollup 侧标记为 `external`，打包时不内联引擎代码，`Game.js` 里的 `import { ... } from "Engine"` 原样保留，由浏览器端 importmap 解析；生产用 terser 压缩，`sourcemap` 关闭（`@` 别名指向 `src/Game`）。

## 2. 技术栈

| 层面 | 选型 |
| --- | --- |
| 语言 | 原生 JavaScript（class 私有字段、可选链）+ JSX 语法 |
| 编译 | Babel（`preset-env` / `preset-react` / `plugin-syntax-jsx`）+ Rollup |
| 渲染 | Canvas 2D，逻辑坐标以「格」为单位，`pixelRatio = 32` |
| 状态 | 普通对象 `$state.save`，无状态管理库 |
| 存档 | `localStorage`（`game` + `gameSlots`） |
| 资源 | 静态 JSON / CSV 文本 / SVG 图集 / MP3，全部 `fetch` 加载 |
| 音频 | `Audio` 对象封装（`Sound`，可开关 BGM/音效） |

逻辑屏幕：横屏 / 桌面为 **23 × 13 格**（`config.json`，736 × 416 像素）；竖屏（手机正向握持）加高为 **23 × 19 格**。中间地图固定 **11 × 11 格**，横屏起于 x=6、y=1，竖屏起于 x=6、y=4。横屏时状态栏居左、操作栏居右竖排；竖屏时地图居中，状态栏置顶、操作栏置底横排。引擎按 `innerHeight > innerWidth` 实时判定方向，监听 `resize` / `orientationchange` / 朝向媒体查询，不再用 CSS 旋转画布。

## 3. 目录结构

```text
src/
  Engine/                 自研渲染引擎（与游戏无关）
    index.js              Engine 入口：加载 config、装配各子系统、主循环
    core/
      Node.js             createNode / patchNode：节点构造、实例复用与销毁
      Render.js           节点树 → Canvas 绘制，含对齐与偏移计算
      Draw.js             具体绘制原语：图片/文字/边框/背景/渐变
      EventStream.js      浏览器事件 → 格坐标、命中检测、冒泡派发
      Loader.js           配置/图片/图集/地图/商店资源加载与进度
      EventEmitter.js     事件总线 on/emit/off/registry
      Sound.js            音频封装
    const/                基础样式、字体、格尺寸常量
    utils/                http（fetch、CSV）、layout（节点偏移换算）
  Game/                   魔塔游戏层
    index.jsx             根组件：Loading / 场景 / 弹窗 / 全局助手
    events/               全局事件处理器（common / panel / item / sound）
    components/           JSX 基础组件：Base/Select、Data/Table、Data/Grid、
                          Layout/Modal、Layout/Column
    ui/
      scene/              Loading / Title / ScrollText / Movie / Window
      modal/              Battle / EnemyInfo / Shop / ShopList / Compass /
                          Config / About / FloorInfo / Inventory / SaveSlots
      event/              Hero（主角）/ EventBlock（地图格子）
      helper/             Msg（飘字）/ Talk（对话）/ FPS
    utils/                save / storage / format / physics(BFS 寻路) /
                          keyboard / mapBlocks / stairs / floorName / rank
public/
  config.json             游戏总配置：标题、屏幕、初始存档、楼层表、资源清单
  Maps/                   MT_START（序章过场）、MT0（序章）、MT1~MT24、MT23e/s/w 分支地图，
                          另有结局过场 MT_END 与示例过场 MT_MOVIE.json
  Shops/                  6 个商店 JSON
  Data/                   mapping.dat（图元映射）、propertyNames.json
  Sprite/                 图集 SVG + .json 属性表（enemys/items/animates/icons/npcs/terrains/boss）
  Image/ Sound/ Fonts/    背景、角色、战斗图；BGM/音效；字体
  Bundle/                 Rollup 构建产物
```

---

## 4. 核心机制解读

### 4.1 一帧发生什么

主循环在 `Engine.gameStart()` / `gameKeyFrame()`，每一帧严格按这个顺序：

```text
1. EventStream.calc(旧 root)
   把本帧浏览器事件换算成 gameX/gameY（格坐标），
   在「上一帧的节点树」上做矩形命中检测，沿 offsetParent 链冒泡派发，
   派发完清空事件队列。

2. createNode($app, null)
   调用根组件 render()，递归构造一整棵新的 JSX 描述树。

3. patchNode(旧 root, 新 root)
   按 creator + props.key 决定复用实例还是销毁重建；
   复用时刷新 props 并重跑 render()，新实例触发 onCreate()，被丢弃的触发 onDestroy()。

4. Render.render(newRoot)
   清屏后递归绘制：bgColor → bgImage → image → text → border → lineGradient，
   子节点的 position/size/align 累加为偏移，最后统一乘 pixelRatio 落笔。
```

这套设计就是「没有 DOM 的 React」：节点只是普通对象 `{ creator, props, children }`，组件实例由 `Object.create(null)` 构造，方法被 bind 到实例上；`onCreate()` / `render()` / `onDestroy()` 分别承担挂载、描述、清理。状态不在组件里，而在 `$state.save`，每帧重算整棵树。

### 4.2 组件能拿到什么

`createInstance()` 向每个组件实例注入：

- 生命周期钩子：`onCreate`、`render`、`onDestroy`
- 上下文：`$config`（只读配置）、`$state`（可改的游戏状态与存档）、`$loader`、`$event`、`$sound`、`$render`
- 自身数据：`props`、`children`、`$createElement`

组件统一 `export default { onCreate(){}, render(){ return (<view/>) } }`。`Grid`、`Table`、`Select` 等通过 `render` prop 实现列表渲染，相当于轻量版的 render props 模式。

### 4.3 事件系统：两条链路

**A. 浏览器输入 → 组件回调（`EventStream`）**
支持 `Click`、`ContextMenu`、`TouchStart/End/Move/Cancel`、`KeyDown/Up`（`onWheel`、`onMouseMove` 在代码中出现但事件流未注册 Wheel/MouseMove）。指针坐标统一从 `clientX/Y`（触摸则取 `touches/changedTouches[0]`）配合 `canvas.getBoundingClientRect()` 换算成 canvas 逻辑坐标，再 `Math.floor(/pixelRatio)` 成格坐标；横竖屏都不再交换或翻转坐标轴。键盘事件没有 `code` 坐标，直接派发给命中的节点。`e.cancelBubble` 可以阻止继续向父节点冒泡。

**A2. 触摸与鼠标统一走 `onClick`（移动端 / 桌面端同一条路径）**
移动端用手指点按，桌面端用鼠标点击，两者在引擎层收敛为同一个 `onClick` 事件，因此所有交互组件（地图寻路、图块、弹窗按钮、对话翻页）只写一套 handler。

`EventStream.callback()` 对触摸做点按识别：`touchstart` 记录起点与时刻，`touchend` 时若位移 ≤ 12px 且按住 ≤ 600ms，判定为一次「点击」，合成一个 `{ type: "click", name: "onClick", canvasX/canvasY, gameX/gameY }` 事件推进命中判定与派发；滑动或长按不触发点击。`touchstart/move/end/cancel` 一律 `preventDefault()`，配合画布的 `touch-action: none`，避免页面滚动、双击缩放与长按菜单。

浏览器在 `touchend` 后通常还会补发一次合成 `click`，同一次点按触发两遍会导致「开门扣两把钥匙」这类错误。引擎用「时间接近（< 800ms）且位置重合（≤ 16px）」双重条件识别并丢弃它，只在位置重合时才拦，避免误伤触屏笔记本上紧接的真实鼠标点击。

**A3. 键盘控制（`src/Game/utils/keyboard.js`）**
引擎把 `KeyDown/KeyUp` 映射成 `onKeyDown/onKeyUp` 并绑定到 `window`；键盘事件没有坐标，会派发到根节点，由根组件统一处理，不依赖命中检测：

- 方向键 → `Floor.tryMove(dx, dy)` 逐格移动；
- Enter / 空格 / J → 朝面前一格交互（面前是 NPC/门/怪时触发对应事件）；
- 弹窗（商店/各面板）打开时地图冻结：↑↓ 在弹窗的选项列表里切换，回车确认当前项；没有选项列表的面板只冻结地图，不响应方向键；
- Esc / X → 关最上层弹窗；没有任何弹窗时 Esc 打开「关于魔塔」；对话中 Esc 跳过整段、空格翻页；
- 标题页没有 `Floor`，↑↓ 交给 `titleRef.moveSelection()`、回车交给 `confirm()`。

**B. 业务逻辑 → 事件总线（`EventEmitter`）**
`events/*.js` 导出 `{ 事件名: handler }`，由根组件 `onCreate()` 一次性 `registry()` 注册。handler 签名为 `(data, mixin)`，其中 mixin 是 `$config/$state/$loader/$sound/$render` 的集合，`this` 指向 EventEmitter 自身，所以 handler 内部可以 `this.emit(...)` 串起后续事件。

已注册的处理器：

| 文件 | 事件 |
| --- | --- |
| `events/common.js` | 流程：`startGame`、`endGame`、`loadGame`、`saveGame`、`gotoMap`、`gotoTitle`、`openShop`、`closeShop`；存档槽：`toggleSaveSlots`、`toggleLoadSlots`、`saveToSlot`、`loadFromSlot`、`restoreSnapshot`、`clearSaveSlot`；地图 DSL：`loadMap`、`setSave`、`checkSave`、`setSaveByStr`、`checkSaveByStr`、`requireFlag`、`removeBlock`、`removeMapBlock`；战斗：`battle`、`enemy`、`closeBattle` |
| `events/panel.js` | `toggleShowEnemyInfo`、`toggleShowCompass`、`toggleShowConfig`、`toggleShowShopList`、`toggleShowAbout`、`toggleShowFloorInfo`、`toggleShowInventory` |
| `events/item.js` | `getItems`、`getItem` |
| `events/sound.js` | `playSound` |

另有组件自行 `on()` 的 `message`（`Msg` 飘字）、`talk`（`Talk` 对话）、`setPath`（`Hero` 寻路）。

### 4.4 数据是怎么驱动画面的

`config.json` 是总入口：标题、屏幕尺寸、初始存档模板、楼层 ID 列表、需要预加载的图片/图集/音频清单。`Loader` 加载完资源后，地图和商店按需通过 `loadMap(id)` / `loadShop(id)` 拉取。

**图元映射（`Data/mapping.dat`）** 是 CSV：首行 `id,type,name`，之后每行把一个数字 ID 映射到图集类别与名称。例如 `21,items,yellowKey`、`81,items,redPotion`。`transform()` 据此得到 `{ image: type, sy: 行号 }`——图集里每个精灵占一行，`sy` 就是帧索引；`npcs`/`enemys`/`animates` 按类型赋予不同帧数。

**地图 JSON（`Maps/MT*.json`）** 结构：

```jsonc
{
  "name": "第1层", "width": 13, "height": 13, "bgm": "area1.mp3",
  "mapTerrains": [ /* 13×13 数字矩阵，0 表示空地 */ ],
  "mapEvents": [
    { "x": 1, "y": 1, "value": 87,
      "events": [ { "type": "loadMap", "data": { "mapId": "MT2", "position": { "x": 1, "y": 2 } } } ] }
  ]
}
```

`mapTerrains` 里的数字既代表墙、地面、星星、岩浆，也代表道具、敌人和门；`mapEvents` 是叠加在地图上的额外交互点（楼梯、NPC、剧情触发器）。

**事件 DSL**：`events` 数组里的每项有 `type` + `data`，数据里出现的 `if` 支持 `condition/yes/no` 分支。属性变更用紧凑字符串表达，例如 `hero.atk:3`、`items.yellowKey:1;blueKey:1`，由 `utils/format.convertPropertyStr()` 解析成对象，`utils/save.setSave/checkSave` 执行增减或校验。MT0 序章里能看到仙子剧情使用 `if + flags.fairy + talk` 的组合。

**道具表（`Sprite/items.json`）**：JSON 为 `id -> { name, type, property }`，图集行序即对象键顺序（0 起），记录里不再存冗余 `sy`。`type=normal/special` 的进背包；`type=update` 的按 `property` 直接改属性。

**商店 JSON**：`title`、`text`（用 `\n` 分行）、`choices[]`，每项含 `need` 与 `effect` 两个属性字符串。

### 4.5 玩法与数值

- 主角属性：`lv / hp / atk / def / exp / money`，外加黄、蓝、红三种钥匙；存档里还有 `floors`、`shops`、`flags`、`mapsDestroyTerrains`、`failedMonsters`（战败过的怪物，禁止再次攻击）、`killedMonsters`（击杀记录，供洞察判断存活），以及设置 `settings`（BGM/音效/FPS/行走速度/快速战斗，外加五个测试开关：无视障碍/无敌模式/洞察全开/罗盘全开/商店全开）和统计 `stats`（击杀、步数、探索楼层、开始时间）。
- 测试区开关：**默认全部关闭**，随存档一起存读，在设置面板「测试」分区逐项点选——
  - **无视障碍**（`cheatMode`）：地图区域内按鼠标右键（移动端长按）即可瞬移到目标格，不寻路、不受墙阻挡、不计步数，落格后照常触发该格事件（楼梯/道具/NPC/怪物）。传送本身不弹消息，目标格自身事件的提示照常。右键事件由 `EventStream` 的 `ContextMenu` 映射产生，画布上已阻止浏览器默认菜单。
  - **无敌模式**（`invincible`）：开战即一击必杀，直接结算胜利。
  - **洞察全开**（`directInsight`）：免圣光徽（`items.book`），洞察图鉴直接可用。
  - **罗盘全开**（`freeCompass`）：免风之罗盘（`items.compass`），罗盘列出配置全部楼层。
  - **商店全开**（`openAllShops`）：免进店记录门槛，列出并可进入所有店铺。
- 战斗：`Battle.calc()` 双方交替出手，伤害为 `max(攻击 - 防御, 0)`；敌人死亡后把 `exp`、`money` 结算给主角并显示胜利提示。战败时血量保留一半（最低 100）、显示「战斗失败」，随后被送回序章 MT0；该怪物按地图格键写入 `save.failedMonsters` 并灰显，之后**禁止再次攻击**（点击弹「曾让你战败，无法再次攻击」，主角不会踏上怪物格）。开战前 `utils/battle.js` 的 `predictBattle()` 会预估耗血：破不了防或预估掉血 ≥ 当前生命时直接拦下，不进战斗；设置里可开「快速战斗」跳过面板直接结算。
- 寻路：`utils/physics.findPath()` 是四方向 BFS，返回带方向标记 `sy` 的路径；`Floor` 沿路径逐格补间，`Hero` 只负责按 `heroView`/`heroFrame` 渲染。`Floor.findPathTo()` 会把楼梯格与实心交互块（NPC、门）当作障碍，避免顺路踩上楼梯换层、或从 NPC 身上穿过去；目标格本身由 BFS 放行，所以点楼梯、点 NPC 仍会走到位再触发对应事件。
- 地图交互（先移动、后事件）：点击图块经 `EventBlock.onClick()` 把坐标交给本层 `Floor.interactBlock()`，点击空地经 `onMapClick()`——两条入口统一走 BFS 寻路 + 逐格补间，**先走到目标格、落格后（`updateTween()` 的 `pendingInteract`）才调 `EventBlock.onBump()`**。移动端触摸与桌面端鼠标在引擎层已统一为 `onClick`，因此移动与桌面行为完全一致。墙/越界/寻路失败弹 message tips 且不移动；门特殊处理（门前判钥匙，无钥匙弹 tips 不进入）。`onBump()` 按图元类型分派——敌人战斗、道具拾取或改属性、门消耗对应钥匙、楼梯换层，事件都在主角已站上该格后发生。
- UI：状态栏（9 项数值）、右侧操作栏（魔塔/层名/洞察/罗盘/商店/物品/读档/存档/设置）、楼层罗盘、商店列表与购买面板、敌人图鉴（**只显示当前楼层出现的怪物**，按地图图块值经 `mapping.dat` 过滤 `type==='enemys'`、去重并按精灵行号排序；无怪物的层显示「本层没有怪物」）、战斗画面、剧情滚动文字、消息飘字、对话、FPS。

### 4.6 存档

- **存档槽**：`localStorage.gameSlots` 存 4 个槽位（`SLOT_COUNT = 4`），每项 `{save, shot, savedAt}`；第 4 位是自动存档（`AUTO_SLOT_INDEX = SLOT_COUNT - 1`），在战斗、开门、换层等关键操作前自动写入。换层时的快照刻意挪到「进入新层、画面渲染完成」之后拍，缩略图才是新楼层。
- **镜像与「继续」**：写槽位时同步写 `localStorage.game` 作为「最近存档」镜像；标题页「继续」优先读镜像，镜像缺失时回退到最近写入的槽位，保证「高亮继续」与「点得动继续」一致。
- `config.save` 初始 `mapId` 是 `MT_START`（序章传说过场），按钮「去救公主」后载入 `MT0`，主角出生点 `(5,9)`，初始 `hp:1000 / atk:10 / def:10`。读档时与模板合并，旧存档缺的新字段由模板补齐。换层时 `gotoMap` 同步 `$state.save.mapId`，存档不会回错层；`Loader.loadMap()` 会把 `loading` 置 true，换层期间显示 Loading 场景。

---

## 5. 设计取向

1. **JSX 只做描述层**：把 UI 写法保留成 JSX，但运行时完全绕开 DOM，既没有浏览器布局开销，也能把命中检测与绘制统一在同一套节点树上。
2. **每帧重建 + diff**：状态改变后不改节点，而是重新描述整棵树；`patchNode` 通过 `creator + key` 复用组件实例，保留组件内部状态，同时触发对应的生命周期。
3. **事件先于渲染**：一帧里先用旧树派发事件、再用新树渲染，事件回调里的状态变更当帧即可见。
4. **资源与逻辑分离**：地图、商店、道具、图元映射全部是 `public/` 下的静态数据，引擎侧只认识 `id` 和字符串 DSL，新增楼层不需要改代码。

---

## 6. 改哪里：入口索引

| 想改什么 | 去哪里 |
| --- | --- |
| 屏幕尺寸、初始属性、资源清单、楼层表 | `public/config.json` |
| 新增一层地图 | `public/Maps/MT*.json`，并把 ID 加进 `config.save.floors` |
| 地图踩点提示（走到某格弹一句说明） | 地图 JSON 顶层 `hints: [{x, y, key, when/unless, text}]` + `Floor.checkHints()` |
| 新增道具 | `public/Sprite/items.json` + `public/Data/mapping.dat` |
| 新增商店 | `public/Shops/*.json`，并把 ID 加进 `config.save.shops` |
| 战斗规则、预判、快速战斗 | `src/Game/ui/modal/Battle.jsx`（11×11 面板、抽帧）、`src/Game/utils/battle.js`（`predictBattle`/战败与击杀标记） |
| 地图交互规则 | `src/Game/ui/event/EventBlock.jsx` 的 `onBump()` / `runEvent()`；同步 handler 返回 `false` 时 `Floor.updateTween()` 退回交互起点 |
| 拾取/开门/换层的时序 | `src/Game/ui/scene/Window/components/Floor.jsx`（`tryMove` → 补间 → `pendingInteract` → 事件） |
| 行走补间与点击寻路 | `Floor.jsx` 的 `updateTween()`（smoothstep，速度取 `save.settings.stepMs`）/ `interactBlock()` / `findPathTo()` / `pollPath()` |
| 标题/商店选项的框与命中 | `src/Game/components/Base/Select.jsx`（`optionSize`、`gap`、`textAlign=center` + `textBaseline=middle`） |
| 右侧操作栏 / 左侧状态栏 | `OperationBar.jsx` / `StatusBar.jsx`（`gap=0.2` + 动态 `firstY` 垂直居中；命中为像素级） |
| 存档 / 读档（4 槽 + 第 4 位自动存档） | `src/Game/utils/save.js`（`SLOT_COUNT`、`saveSlot`、`saveAuto`）+ `src/Game/ui/modal/SaveSlots.jsx`；截图在 `events/common.js` 的 `snapshotAuto()` |
| 全局事件 | `src/Game/events/*.js`（common / panel / item / sound） |
| 关于魔塔 / 本层情报弹窗 | `src/Game/ui/modal/About.jsx`、`FloorInfo.jsx`（右栏顶部「魔塔」与楼层名触发） |
| 冒险称号 | `src/Game/utils/rank.js`（按击杀数分级，About 弹窗使用） |
| 随身物品弹窗 | `src/Game/ui/modal/Inventory.jsx`（只收剑/盾/特殊道具，特殊道具按 `items.json` 的 `type=special` 自动收集） |
| 界面配色 / 字号 / 边框 | `src/Game/ui/modal/theme.js`（全局唯一令牌源） |
| 渲染与输入 | `src/Engine/core/Render.js`、`Draw.js`、`EventStream.js`；偏移换算见 `src/Engine/utils/layout.js` |
| 键盘控制 | `src/Game/utils/keyboard.js`（方向键移动、Enter/空格交互、弹窗内 ↑↓ 选择/回车确认、Esc 取消/无弹窗时打开关于、对话中空格翻页） |
| 无视障碍（右键瞬移 / 移动端长按） | `EventStream.js` 的 `ContextMenu` 映射 + `Floor.onContextMenu()`；开关在 `Config.jsx`，存于 `save.settings.cheatMode` |
| 主角朝向 / 动画 | `src/Game/ui/event/Hero.jsx`；精灵图 `public/Image/Characters/hero.svg`（4 行朝向 × 4 列帧） |
| 怪物 / NPC 帧动画 | `EventBlock.jsx` 的 `transform()` 帧数表、`onCreate()` 的 `createLoop`、`render()` 的 `sposition.sx` |
| 换层重建（避免图块错位） | `events/common.js` 的 `gotoMap()` + `<Window key=mapId:epoch>` / `<Floor key={mapId}>` / `<EventBlock key={getKey(...)}>` |
| 楼梯落点计算 | `src/Game/utils/stairs.js`（按目标层里指回本层的楼梯块定位） |
| 楼层中文名 | `src/Game/utils/floorName.js`（含 23 层三条支线的命名） |
| 节点 diff 与生命周期 | `src/Engine/core/Node.js` |
| 罗盘楼层弹窗 | `src/Game/ui/modal/FloorListModal.jsx` 的 `createFloorListModal()`，现在只有 `Compass.jsx` 使用 |
| 过场电影 | `src/Game/ui/scene/Movie/index.jsx`，数据格式见 `public/Maps/MT_MOVIE.json` |
| 图块键与障碍标记 | `src/Game/utils/block.js` 的 `getBlockKey()` / `markDestroyed()` / `isSolidBlock()` |

---

## 7. 文档导航

| 文档 | 讲什么 |
| --- | --- |
| [`ABOUT.md`](ABOUT.md) | 工程详解：引擎 / 游戏层 / 内容数据 / 故事四条线，模块职责、事件 DSL、战斗寻路、存档、性能与缺口 |
| [`PROCESS.md`](PROCESS.md) | 一页纸现状：工程坐标、资产盘点、已完成模块、主线覆盖、已知缺口与下一步 |
| [`docs/开发日志与进度.md`](docs/开发日志与进度.md) | 过程记录：逐轮实测结论、修复过的缺陷、代码优化清单 |
| [`docs/变更说明-2026-12-08.md`](docs/变更说明-2026-12-08.md) | 按条目编号的逐日变更说明（当日最新，含每项的做法与验收） |
| [`docs/变更说明-2026-12-07.md`](docs/变更说明-2026-12-07.md) | 前一日的逐条变更说明 |
| `docs/变更说明-2026-12-05/06.md` | 更早两天的逐条变更说明 |
| [`docs/复查报告-2026-12-06.md`](docs/复查报告-2026-12-06.md) | 阶段性复查结论与遗留问题清单 |
| [`docs/地图生成指南.md`](docs/地图生成指南.md) | 地图 JSON 字段、图元 ID、事件 DSL 写法 |
| [`docs/静态资源使用.md`](docs/静态资源使用.md) | 图集 / 图片 / 音频 / 字体等资源清单与加载方式 |
| [`docs/地图审查报告.md`](docs/地图审查报告.md) | 27 张地图的数据体检结论 |
| [`docs/无敌模式改动与验证报告.docx`](docs/无敌模式改动与验证报告.docx) | 无敌模式改动点与实测验证记录 |
