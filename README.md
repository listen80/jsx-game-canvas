# jsx-game-canvas（JSX 版魔塔）

用**自研的 JSX-on-Canvas 渲染器**实现的网页版《魔塔》（Magic Tower）原型。

整个游戏画面只有一张 `<canvas>`：没有 React、Vue，也没有 DOM 组件。JSX 在这里只是「描述画面树」的语法——Babel 把 `<view />` 编译成 `createNode()` 调用，自研 Engine 每帧重建并 diff 这棵树，再交给 Canvas 2D 画出来。

> 状态说明：工程骨架、渲染/事件框架、24+ 层地图与剧情数据都已就位；主线交互（移动、拾取、战斗、换层、商店）已在无头浏览器中实玩通过。第 6 节记录实测结果与仍未完成的部分。

---

## 1. 快速开始

```bash
yarn install
yarn start     # 开发模式，http://localhost:9008
yarn build     # 生产构建，输出到 public/Bundle/
yarn lint
```

- **必须通过 HTTP 访问**。`src/Engine/index.js` 的 `checkRunTime()` 只拒绝 `file:` 协议，其余按 `fetch / Promise / requestAnimationFrame / Canvas 2D` 能力检测（不再依赖 `navigator.userAgentData`，Firefox / Safari 也能运行）；直接双击 `public/index.html` 会弹窗报错。
- `yarn start` 使用 `rollup-plugin-serve`，以 `public/` 为静态根目录；标题菜单的「继续」读档由玩家手动触发（开发模式自动读档已移除）。
- `public/Bundle/` 里已有构建产物（`Engine.js`、`Game.js` 及 sourcemap），因此 `public/` 可以直接当静态站点托管。
- 入口是 `public/index.html`：

```html
<script type="module">
  import Engine from "./Bundle/Engine.js";
  import Mota from "./Bundle/Game.js";
  window.mota = new Engine(Mota);
</script>
```

- 构建为 Rollup 多入口：`Engine` 和 `Game` 分别打包；生产用 terser 压缩，开发用 sourcemap 并启动本地服务。`@` 别名指向 `src/Game`。

---

## 2. 技术栈

| 层面 | 选型 |
| --- | --- |
| 语言 | 原生 JavaScript（用到 class 私有字段、可选链）+ JSX 语法 |
| 编译 | Babel（`preset-env` / `preset-react` / `plugin-syntax-jsx`）+ Rollup |
| 渲染 | Canvas 2D，逻辑坐标以「格」为单位，`pixelRatio = 32` |
| 状态 | 普通对象 `$state.save`，无状态管理库 |
| 存档 | `localStorage`，key 为 `game` |
| 资源 | 静态 JSON / CSV 文本 / PNG 图集 / MP3，全部 `fetch` 加载 |
| 音频 | `Audio` 对象封装（当前实现中播放被禁用，见第 7 节） |

逻辑屏幕为 **23 × 13 格**（`config.json`），对应 736 × 416 像素；地图区域是其中 13 × 13 格，位于 x=5 起始处。`public/index.html` 在窄屏（≤575px）用 CSS 把画布旋转 90° 以适配手机横屏。

---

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
    utils/http.js         fetch JSON/文本/图片/音频、CSV 解析、字体加载
  Game/                   魔塔游戏层
    index.jsx             根组件：Loading / 场景 / 弹窗 / 全局助手
    transform.js          图集 ID → 绘制参数（与 EventBlock 内实现重复）
    events/               全局事件处理器（common / mota / item / sound）
    components/           JSX 基础组件：Animate / Select / Scroll / Text /
                          Grid / Table / LinearGradient / Modal
    ui/
      scene/              Loading / Title / ScrollText / Movie / Window
      modal/              Battle / EnemyInfo / Shop / ShopList / Compass /
                          Config / Statistics
      event/              Hero（主角）/ EventBlock（地图格子）
      helper/             Msg（飘字）/ Talk（对话）/ FPS
    utils/                save / storage / format / physics(BFS 寻路) / string
public/
  config.json             游戏总配置：标题、屏幕、初始存档、楼层表、资源清单
  Maps/                   MT0（序章）、MT1~MT24、MT23e/s/w（第23层·东/南/西）分支地图 JSON，另有示例过场 MT_MOVIE.json
  Shops/                  6 个商店 JSON
  Data/                   mapping.dat（图元映射）、propertyNames.json
  Sprite/                 图集 PNG + .dat 属性表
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
   按 createtor + props.key 决定复用实例还是销毁重建；
   复用时刷新 props 并重跑 render()，新实例触发 onCreate()，被丢弃的触发 onDestroy()。

4. Render.render(newRoot)
   清屏后递归绘制：bgColor → bgImage → image → text → border → lineGradient，
   子节点的 position/size/align 累加为偏移，最后统一乘 pixelRatio 落笔。
```

这套设计就是「没有 DOM 的 React」：节点只是普通对象 `{ createtor, props, children }`，组件实例由 `Object.create(null)` 构造，方法被 bind 到实例上；`onCreate()` / `render()` / `onDestroy()` 分别承担挂载、描述、清理。状态不在组件里，而在 `$state.save`，每帧重算整棵树。

### 4.2 组件能拿到什么

`createInstance()` 向每个组件实例注入：

- 生命周期钩子：`onCreate`、`render`、`onDestroy`
- 上下文：`$config`（只读配置）、`$state`（可改的游戏状态与存档）、`$loader`、`$event`、`$sound`、`$render`
- 自身数据：`props`、`children`、`$createElement`

组件统一 `export default { onCreate(){}, render(){ return (<view/>) } }`。`Grid`、`Table`、`Select` 等通过 `render` prop 实现列表渲染，相当于轻量版的 render props 模式。

### 4.3 事件系统：两条链路

**A. 浏览器输入 → 组件回调（`EventStream`）**
支持 `Click`、`ContextMenu`、`TouchStart/End/Move/Cancel`、`KeyDown/Up`（`onWheel`、`onMouseMove` 在代码中出现但事件流未注册 Wheel/MouseMove）。指针坐标统一从 `clientX/Y`（触摸则取 `touches/changedTouches[0]`）配合 `canvas.getBoundingClientRect()` 换算成 canvas 逻辑坐标，再 `Math.floor(/pixelRatio)` 成格坐标；竖屏下 `#game` 被 `rotateZ(90deg)`，换算时会据此交换并翻转坐标轴。键盘事件没有 `code` 坐标，直接派发给命中的节点。`e.cancelBubble` 可以阻止继续向父节点冒泡。

**A2. 触摸与鼠标统一走 `onClick`（移动端 / 桌面端同一条路径）**
摇杆已移除。移动端用手指点按，桌面端用鼠标点击，两者在引擎层收敛为同一个 `onClick` 事件，因此所有交互组件（地图寻路、图块、弹窗按钮、对话翻页）只写一套 handler。

`EventStream.callback()` 对触摸做点按识别：`touchstart` 记录起点与时刻，`touchend` 时若位移 ≤ 12px 且按住 ≤ 600ms，判定为一次「点击」，合成一个 `{ type: "click", name: "onClick", canvasX/canvasY, gameX/gameY }` 事件推进命中判定与派发；滑动或长按不触发点击。`touchstart/move/end/cancel` 一律 `preventDefault()`，配合画布的 `touch-action: none`，避免页面滚动、双击缩放与长按菜单。

浏览器在 `touchend` 后通常还会补发一次合成 `click`，同一次点按触发两遍会导致「开门扣两把钥匙」这类错误。引擎用「时间接近（< 800ms）且位置重合（≤ 16px）」双重条件识别并丢弃它，只在位置重合时才拦，避免误伤触屏笔记本上紧接的真实鼠标点击。

**A3. 键盘控制（TODO，未实现）**
引擎已把 `KeyDown/KeyUp` 映射成 `onKeyDown/onKeyUp` 并绑定到 `window`，但键盘事件没有坐标，会被直接派发到根节点；目前没有任何组件声明这两个 handler，因此按键不影响游戏。后续接入方式：在根 view 上声明 `onKeyDown`，按 `e.code` 分派方向键/WASD → `Floor.tryMove(dx, dy)` 逐格移动，Enter/空格 → 触发当前控件的 `onClick`。接入点注释在 `EventStream.js` 与 `Floor.jsx`。

**B. 业务逻辑 → 事件总线（`EventEmitter`）**
`events/*.js` 导出 `{ 事件名: handler }`，由根组件 `onCreate()` 一次性 `registry()` 注册。handler 签名为 `(data, mixin)`，其中 mixin 是 `$config/$state/$loader/$sound/$render` 的集合，`this` 指向 EventEmitter 自身，所以 handler 内部可以 `this.emit(...)` 串起后续事件。

已注册的处理器：

| 文件 | 事件 |
| --- | --- |
| `events/common.js` | `startGame`、`loadGame`、`saveGame`、`gotoMap`、`gotoTitle`、`openShop`、`closeShop` |
| `events/mota.js` | `toggleShowEnemyInfo`、`toggleShowCompass`、`toggleShowShopList`、`toggleStaticList`、`toggleShowConfig` |
| `events/item.js` | `getItems`、`getItem` |
| `events/sound.js` | `playSound` |

另有组件自行 `on()` 的 `message`（`Msg` 飘字）、`talk`（`Talk` 对话）、`setPath`（`Hero` 寻路）。

### 4.4 数据是怎么驱动画面的

`config.json` 是总入口：标题、屏幕尺寸、初始存档模板、楼层 ID 列表、需要预加载的图片/图集/音频清单。`Loader` 加载完资源后，地图和商店按需通过 `loadMap(id)` / `loadShop(id)` 拉取。

**图元映射（`Data/mapping.dat`）** 是 CSV：首行 `id,type,name`，之后每行把一个数字 ID 映射到图集类别与名称。例如 `21,items,yellowKey`、`81,items,redPotion`。`transform()` 据此得到 `{ image: type, sy: 行号 }`——图集里每个精灵占一行，`sy` 就是帧索引；`npcs`/`enemy`/`animates` 按类型赋予不同帧数。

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

**道具表（`Sprite/items.dat`）**：CSV `id,name,type,property`。`type=normal/special` 的进背包；`type=update` 的按 `property` 直接改属性。

**商店 JSON**：`title`、`text`（用 `\n` 分行）、`choices[]`，每项含 `need` 与 `effect` 两个属性字符串。

### 4.5 玩法与数值

- 主角属性：`lv / hp / atk / def / exp / money`，外加黄、蓝、红三种钥匙；存档里还有 `floors`、`shops`、`flags`、`mapsDestroyTerrains`、`failedMonsters`（战败过的怪物，禁止再次攻击），以及设置 `settings`（声音/FPS/行走速度/作弊模式）和统计 `stats`（击杀、步数、探索楼层、开始时间）。
- 作弊模式：默认开启，在地图区域内**按鼠标右键即可瞬移到该格**——不寻路、不受墙阻挡、不计步数，落格后照常触发该格事件（楼梯/道具/NPC/怪物）；可在设置面板关闭。传送本身不弹消息，目标格自身事件（拾取/开门/战斗/换层）的提示照常。右键事件由 `EventStream` 的 `ContextMenu` 映射产生，画布上已阻止浏览器默认菜单。
- 战斗：`Battle.calc()` 每 3 帧双方交替出手，伤害为 `max(攻击 - 防御, 0)`；敌人死亡后把 `exp`、`money` 结算给主角并显示胜利提示。战败时主角被送回 MT0、血量兜底为 1，该怪物按地图格键写入 `save.failedMonsters` 并灰显，之后**禁止再次攻击**（点击弹「曾让你战败，无法再次攻击」，主角不会踏上怪物格）。
- 寻路：`utils/physics.findPath()` 是四方向 BFS，返回带方向标记 `sy` 的路径；`Hero` 负责沿路径移动，按格子是否被占用决定「走过去」还是「触发事件」。
- 地图交互（先移动、后事件）：点击图块经 `EventBlock.onClick()` 把坐标交给本层 `Floor.interactBlock()`，点击空地经 `onClickx()`——两条入口统一走 BFS 寻路 + 逐格补间，**先走到目标格、落格后（`updateTween()` 的 `pendingInteract`）才调 `EventBlock.onZhuangji()`**。移动端触摸与桌面端鼠标在引擎层已统一为 `onClick`，因此移动与桌面行为完全一致。墙/越界/寻路失败弹 message tips 且不移动；门特殊处理（门前判钥匙，无钥匙弹 tips 不进入）。`onZhuangji()` 按图元类型分派——敌人战斗、道具拾取或改属性、门消耗对应钥匙、楼梯换层，事件都在主角已站上该格后发生。
- UI：状态栏（9 项数值）、右侧操作栏（魔塔/层名/怪物/罗盘/商店/物品/读档/存档/设置）、楼层罗盘、商店列表与购买面板、敌人图鉴（**只显示当前楼层出现的怪物**，按地图图块值经 `mapping.dat` 过滤 `type==='enemys'`、去重并按精灵行号排序；无怪物的层显示「本层没有怪物」）、战斗画面、剧情滚动文字、消息飘字、对话、FPS。

### 4.6 存档

`saveGame()` 把 `$state.save` 序列化到 `localStorage.game`；`loadGame()` 读出后与 `config.save` 模板 `Object.assign` 合并，再跳到存档楼层。`config.save.mapId` 默认是 `MT0`（序章），出生点 `(6,10)`；主角初始 `hp:1000 / atk:10 / def:10`。换层时 `gotoMap` 会同步 `$state.save.mapId`，存档不会回错层；`Loader.loadMap()` 会把 `loading` 置 true，换层期间同样显示 Loading 场景（原先只有首次加载才会显示）。

---

## 5. 设计取向

1. **JSX 只做描述层**：把 UI 写法保留成 JSX，但运行时完全绕开 DOM，既没有浏览器布局开销，也能把命中检测与绘制统一在同一套节点树上。
2. **每帧重建 + diff**：状态改变后不改节点，而是重新描述整棵树；`patchNode` 通过 `createtor + key` 复用组件实例，保留组件内部状态，同时触发对应的生命周期。
3. **事件先于渲染**：一帧里先用旧树派发事件、再用新树渲染，事件回调里的状态变更当帧即可见。
4. **资源与逻辑分离**：地图、商店、道具、图元映射全部是 `public/` 下的静态数据，引擎侧只认识 `id` 和字符串 DSL，新增楼层不需要改代码。

---

## 6. 当前完成度

已在浏览器中实测通过（生产构建 + 本地静态服务 + 无头 Chrome，逐帧点击验证，控制台无异常、无未捕获 Promise 拒绝）：

- 标题「开始」进入 MT1；点击空格移动主角；点击红药水后 `hp 1000 → 1200`，图块随即消失。
- 点击骷髅人触发战斗面板：回合结算 `hp 1000 → 885`、`exp +4`、`money +5`；点击胜利提示后敌人从地图移除。
- 地图事件 `loadMap` 可换层（MT1 楼梯 → MT2，落点 `(1,2)`）；罗盘可直接跳到 MT0 序章并显示滚动文字。
- 商店列表可正常打开 `expShop1` 详情面板。
- 移动端：左下虚拟摇杆推动主角逐格移动（右推 `x 6→7`、上推 `y 11→10`，松手即停）；撞红药水 `hp 1000→1200` 且图块消失，撞骷髅弹出战斗，撞楼梯换层 MT1→MT2；持续按住可跨多格。竖屏（`rotateZ(90deg)`）下摇杆方向按画面旋转换算正确。真实 `touch` 点击图块（非摇杆）在修正触摸坐标后同样生效。
- 行走补间（本轮）：逐帧采样确认主角渲染坐标在 140ms 内从一格平滑滑到下一格（如 `y 11 → 10.89 → 10.78 → … → 10`），期间逻辑坐标 `save.position` 始终停在旧格，补间结束才落格。点击远处空地走 BFS 路径一格格前进（实测 `(6,9) → (11,8)` 逐格走 6 步，不再瞬移到终点后倒走）。
- 钥匙与开门（本轮）：摇杆撞 MT1 红钥匙 `(5,10)` → `redKey 0→1`、图块消失；撞红门 `(6,9)` → 钥匙 `1→0`、门消失、主角踏上该格。控制台全程零异常。
- 朝向与行走动画（本轮）：主角精灵 `Characters/hero.png` 是 4 行×4 列（行 0/1/2/3 = 下/左/右/上，列为行走帧）。此前 `Hero.render()` 没传 `sposition`，主角永远只画左上角第 0 帧（不转向、无动画）。现 `sposition={{ sx: heroFrame, sy }}`，朝向取 `save.position.sy`、补间时按进度切列。四方向截图逐一确认：正面/左侧/右侧/背面正确，走路中 `heroFrame` 在切列。
- 打穿到 10 层（本轮）：自动逐层验证 MT1 → MT10 全程换层，每层楼梯 `loadMap` 事件都把主角送到下一层落点，MT10 地图/主角/UI/摇杆渲染正常，控制台零异常。每层在真实寻路下还验证了撞敌人战斗、撞门消耗钥匙、拾取道具的交互链路。
- 先移动后事件 + 不可达提示（本轮）：hook `onZhuangji` 采样确认事件触发瞬间主角逻辑/渲染坐标都已在目标格——红钥匙 `(6,11)→(5,10)` 落格后才 `redKey 0→1`；敌人 `(3,9)→(2,9)` 落格后才弹战斗；楼梯 `(1,2)→(1,1)` 落格后才换层到 MT2；红门 `(6,10)→(6,9)` 落格开门消耗 `1→0`。撞墙 tips「前面是墙，无法通过」、无钥匙门 tips「你没有红色钥匙」、寻路失败 tips「无法到达那里」均实测弹出且主角不移动。全程零异常。
- 主流程整轮复跑（本轮）：用引擎自身的 `tryMove` → 140ms 补间 → `pendingInteract` 落格事件链路，配合自动驾驶 BFS（避开墙、门、下楼梯与商店），从 MT1 连续跑到 MT10，逐层经过战斗、开门、拾取与换层，控制台零异常。`getTopURL` 报错不在项目源码/依赖中，来自浏览器扩展注入，与游戏无关。
- 商店购买（本轮）：打开 `keyShop1`，购买「黄钥匙(10)」实测 `money 9999→9989`、`yellowKey 9→10`，`closeShop` 后 `shopId` 归零。
- 存档/读档（本轮）：在 MT10 存档（写入 `localStorage.game` 的 `mapId=MT10`），篡改内存状态后读档，正确回到 MT10 且坐标 `(5,7)`、金钱 209 全部恢复。此前 `gotoMap` 只改 `$state.mapId` 不同步 `save.mapId`，导致任何层存档后读档都回 MT1，本轮已修。
- 序章小仙子（本轮）：初始层改为 MT0（序章），出生点 `(6,10)`；仙子在 `(5,9)`（画面中间偏下）。走到仙子格触发 28 段对话，逐句点击翻页，读完后发放黄/蓝/红钥匙各 1 把、`flags.fairy=-1`，对话面板白框黑底显示在画面下方。对话链路修完后从 MT0 重跑到 MT10 全程零异常。
- 已移除障碍的寻路（本轮）：MT1 骷髅兵格 `(2,9)` 左右均为空地，移除前 `findPathTo()` 返回 0（BFS 判定不可达），写入 `mapsDestroyTerrains` 标记移除后返回 2（直线穿过）。门/怪物移除后视觉隐藏、`tryMove` 放行，但 BFS 曾继续绕路或报 NO PATH，本轮已修。
- 商店退出按钮（本轮）：商店面板高度 9→10，底部新增白框「退出」按钮，真实点击后 `shopId: keyShop1 → null`、弹窗关闭回到 MT0 地图，零异常。`onExit()` 统一走 `closeShop` handler（不直接改 `$state`），所有商店共用同一组件，均带该按钮。
- 长时间全量测试（本轮）：逐层加载全部 27 层（MT0~MT24）零异常；实测修复 7 项缺陷后，从 MT0 自动驾驶打回 MT10，战斗/开门/拾取/换层全链路零异常。
- 第二轮深度测试（本轮）：全量 DSL 类型递归扫描（11 类）逐一验证 handler 覆盖；MT22 三岔路（MT21/MT23w/MT23e/MT23s）换层落地正确，MT21→MT_END 通关层到达且「点击继续」可回 MT0；存档完整恢复（层号/坐标/全属性/道具/flags/floors）零差异；6 类商店全部打开、真实点击购买与钱不足拒绝均正常；5 个弹窗开关与遮罩点击关闭、摇杆逐格移动、MT2 enemy 链清门全部通过。最终 MT0→MT10 主流程回归零异常。
- 第三轮深度测试（本轮）：5 个弹窗逐个打开截图核验渲染；敌人图鉴 31 条数据分 4 页、真实点击翻页正确（第 1→2 页，页码/图标/属性列均对）；战斗僵局（双方攻防相等）实测 5 秒 hp 不减、点击「撤退」后正常退出且血量保留；MT0 黄门无钥匙撞门不移动、有钥匙消耗 1 把并写入 `mapsDestroyTerrains`；MT_END「点击继续」回 MT0。全量 DSL 扫描发现 `setBlock`/`hide`（MT22 通关剧情）无 handler，但其目标地图 `MT_1` 与图块 181/octopus 均不存在，属原游戏废弃数据，静默丢弃不崩。最终综合回归（图鉴翻页→僵局撤退→主流程 autodrive）全程零异常。
- 换层声音（第四轮）：隔离 dev 模式 `Title.onCreate` 自动读档的干扰后实测 MT0→MT1→MT19，每次换层旧 BGM 均被 pause 并从缓存移除、目标层 BGM 各播放一次，缓存始终只保留当前层，零异常。生产构建无 dev 自动读档，不受干扰。
- 遗留项收尾实测（本轮）：无头浏览器真实点击打开设置面板，逐项切换后 `bgm=false / se=false / showFps=false / stepMs=90` 全部写入存档并生效；统计面板显示 9 行真实数据、探索楼层 1/27、步数与击杀随游戏更新；MT0→MT1 换层后 `blockRegistry` 旧层 key 为 0、新层 136 个；`MT_MOVIE` 两帧过场自动/点击推进后正确回到 MT0；全程零异常、零 console error。
- 三项交互问题实测（本轮）：`gotoMap` 调用瞬间 `loader.loading=true / loaded=0`，加载完成后 `loading=false`；注入返回 false 的事件后点仙子格，主角从 `(6,10)` 出发最终回到 `(6,10)` 而非站上目标格；标题「继续」在按钮上半格 `(11,9)` 真实点击可跳回存档层 MT2，无存档时留在标题并提示；MT1→MT10 连续换层十次全部到达、零异常。
- 商店选项框（本轮）：6 个商店逐个打开截图核验——原先选项框仅 3 格宽、文字（如「购买1把黄钥匙(10)」）溢出边框且左对齐、描边参数 `border={{width:3,height:5}}` 的 height 无效且缺 color。`Select` 新增 `optionSize`（宽/高/字体/边框），选项 view 按框宽 `textAlign=center` + `textBaseline=middle` 居中、统一白色细边框；`Shop.jsx` 把选项框加宽到 7 格并在面板内居中。实测六种商店文字全部完整显示在框内、水平+垂直居中、白框清晰；点击「增加800点生命」使 hp 1000→1800 且面板关闭；标题页「开始/继续」共用 Select 保持正常，零异常。
- 商店列表显示中文名（本轮）：`ShopList.jsx` 原先列表项 `text={shopId}` 直接显示英文 id。`shopName(id)` 改为从 `$loader.getResource("shops")[id].title` 取中文名；因商店 JSON 是按需加载、首次打开列表时缓存为空，`ensureShopData()` 在 render 中对未加载的 shopId 调 `loadShop()` 补齐（用 `pendingShopIds` Set 去重避免每帧重复请求），数据到位后每帧重渲染自动切换成中文名。点击改传独立的 `shopId` prop（不再依赖显示文本）。实测开局缓存 0→打开列表后 6、六项显示「3楼商店/11楼商店/5楼老人/13楼老人/5楼钥匙商人/12楼钥匙商人」居中无溢出，点第一项正确打开 `moneyShop1`，零异常。

本次实玩定位并已修复的问题：

- `ShopList` / `StatusBar` 把事件对象当成 props 解构，导致商店请求 404、状态栏点击无效。
- `Compass` / `Config` / `Statistics` 向 `gotoMap` 传对象而 handler 期望字符串，换层失败后卡回标题。
- `EventBlock` 读 `props.event` 而地图写 `events`；`onClick()` 不调用 `onZhuangji()`，拾取/开门/战斗都不触发。
- 事件总线缺 `battle`、`loadMap`、`setSaveByStr`、`checkSaveByStr`、`removeBlock` 等 handler；`EventEmitter.emit()` 不返回 handler 结果，条件判断恒假。
- `Battle` 用 `style` 传布局参数（引擎只认 `position` / `size`），面板错位到左上角；`callback` 引用未定义变量；精灵取帧参数放在 `sposition`（应为 `spixelRatio`），一个精灵画成 4 个。
- 道具定义从 `save.items` 读取（那里只有钥匙计数），实际应取图集数据 `sprites.items`。
- `Sound.control()` 首行 `return null` 关闭了音频；`Loader.loadMovie()` 漏 import；`transform.js` 访问 Loader 私有字段。
- 存档字段统一到 `save.items`，按「地图,x,y」记录已清除图块。
- enemy DSL 事件（本轮）：地图 DSL 有 8 处 `enemy` 事件（如 MT2 金卫士守门），但事件总线无 `enemy` handler，`emit("enemy","yellowKnight")` 静默失败——战士不拦路、直接走过去。补 handler：按敌人 id 从 `sprites.enemys` 取完整数据后走 `battle`，并接上 `next` 事件链，战斗结束后清掉守门的两扇门。
- `removeBlock` DSL 数据格式（本轮）：地图 DSL 的 `removeBlock`/`removeSelf` data 是 `[x,y]` 数组（如 MT2 清 `[8,8]`/`[10,8]`、MT4 小偷修路），但 handler 当 key 字符串写进 `mapsDestroyTerrains`，且 `EventBlock.runEvent()` 无条件 emit `this.key` 忽略 data。修 handler 兼容数组→`mapId,x,y`，并让 runEvent 传 `data || this.key`（无 data 才移除自身）。
- 战斗失败分支（本轮）：`hero.hp<=0` 后战斗不结束、`hp` 持续变负（实测 -8749）、卡死循环无法退出。改为 hp 钳到 0、显示「战斗失败」、停止结算；点击后不执行胜利回调（敌人保留）、hp 兜底为 1 并回 MT0 序章。
- 统计/设置弹窗（本轮）：`Statistics.jsx`/`Config.jsx` 给 `<Grid>` 传 `render={JSX数组}`，而 Grid 期望 `data` + `render` 函数，导致 `data.map` undefined、弹窗渲染空白。改用正确 Grid 用法，并修 onClick 关错弹窗（`toggleShowCompass`）与事件名。
- 弹窗点击冒泡（本轮）：罗盘点 MT5 后事件序列为 `toggleShowCompass → gotoMap(MT5) → loadGame → gotoMap(MT0)`——点击冒泡到下层操作栏「读档」按钮把楼层覆盖回 MT0。给 Compass/Config/Statistics 的 onClick 与 Modal 遮罩加 `e.cancelBubble = true`；Modal 遮罩改用 `onClose` 回调（原读 `props.onClick`，导致点遮罩关不掉）。
- 已清除的门/怪物参与 BFS 寻路（本轮）：`Floor.findPathTo()` 原用 `onCreate()` 时的 `mapTerrainsData` 快照寻路，而图块移除只写 `save.mapsDestroyTerrains`（渲染层据此隐藏、`tryMove()` 据此放行），快照里该格仍是非零障碍，导致视觉上已清空却绕路甚至 NO PATH。改为寻路时按 `mapsDestroyTerrains` 实时把已移除格算作空地。
- 触摸支持（本轮）：`EventStream` 把触摸事件名写成不存在的 `TouchUp`，且触摸没有 `offsetX/offsetY` 导致点击图块坐标错误；现改为 `TouchEnd` 并用 `clientX/Y + getBoundingClientRect` 换算，兼容竖屏旋转。新增 DOM 摇杆与 `Floor.tryMove()` 逐格移动链路（此前主角只能点击瞬移，BFS 寻路是死代码）。
- 音效加载崩溃（第二轮）：MT22 剧情事件 `{"type":"playSound","name":"unlockCtrl.mp3"}` 把文件名放在 `name` 而非 `data`，`runEvent()` 只传 `data` 导致 handler 拼出 `Sound/undefined/undefined`；且 `loadSound()` 的 error 回调把 audio 当 `(src, el)` 第一个参数传入，使 `el=undefined`，`Sound.control()` 里 `el.loop` 赋值抛 `Cannot set properties of undefined (setting 'loop')`。修：`runEvent()` 对 playSound 传整事件；handler 兼容 `name`/`data`/字符串并默认按 `se` 目录；`loadSound()` error 回调改传 `(src, null)`；`Sound.control()` 对空 el 静默降级（文件 `unlockCtrl.mp3` 本就不存在，也不再崩）。
- 结局「点击继续」无法命中（第二轮）：`ScrollText.continueMessage` 的 `size` 被注释掉，引擎命中判定按 `size.width/height` 算，宽高为 0 导致通关层 MT_END 的按钮永远点不到、游戏卡死。补 `size:{width:8,height:2}`，MT_END 点击后正确回 MT0 重开。
- 弹窗遮罩关闭（第二轮）：`index.jsx` 里除 EnemyInfo 外 5 个 Modal 都没传 `onClose`，点遮罩关不掉罗盘/商店列表/商店/统计/设置。统一补 `onClose`（战斗弹窗刻意不接，避免绕过结算中断事件链）。
- 战斗僵局卡死（第三轮）：双方攻防相等（`hero.atk<=enemy.def && enemy.atk<=hero.def`）时谁都扣不了血，`Battle.calc()` 的 tick 无限空转、`battleMsg` 永不出现，而 `onClick()` 只在 `battleMsg` 存在时才响应，导致战斗无法退出。加僵局检测直接给出「攻击不足以破防，点击撤退」提示，点击后 `closeBattle` 且敌人保留、事件链不推进、血量不损失。
- 敌人图鉴退化与溢出（第三轮）：`EnemyInfo` 的 `render2()`（Table + 名字/生命/攻击/防御/损失完整列）被弃用，`render()` 改用简化 Grid 只列名字，属性列全丢；31 条敌人数据按 1 格行距排布远超 11 格弹窗、底部大量溢出黑框。恢复 Table 版并用 `checkBattle()` 补出「损失」列数据；改分页（每页 10 条、共 4 页）+ `Table` 新增 `rowStep` 压缩行距。另修翻页按钮无法命中：按钮 `position.y=10.1`、`size.height=0.9` 使命中区间 [11.1,12) 内无整数，而引擎 `gameY` 经 `Math.floor` 只取整数——改为整数 y=10、height=1 后命中正常。
- 换层声音残留（第四轮）：`Sound.control()` 每次播放都新建 Audio 且不缓存引用，换层时 `Floor`/`ScrollText` 各自 pause 持有的对象，但 `loadSound` 的 `canplay` 回调异步触发，pause 之后回调仍可能 `play()`，旧 BGM 复活叠加；且 MT0 序章走 `ScrollText`（无 key），startGame 时 mapId 置 null 又回 MT0 在同一帧完成、组件不重建，停声后无人重播。改：`Sound` 按 `type/name` 缓存 Audio 并新增 `stopAll()`（pause + 清缓存 + 使在途 canplay 回调失效）；`gotoMap`/`gotoTitle` 入口统一 `stopAll()`；BGM 播放统一收归 `gotoMap` 的 loadMap 回调，`Floor`/`ScrollText` 不再各自播放或暂停；`ScrollText.onDestroy` 补空 Audio 防御。
- 钥匙拾取（本轮）：根组件只 `registry()` 了 `common/mota/sound`，`events/item.js` 的 `getItem` 从未注册——红药水走 `setSaveByStr` 所以有效，钥匙走 `getItem` 因此拾取后不计数、门打不开。现补上 `itemEvent` 注册。
- 行走补间（本轮）：`Floor` 把逻辑格坐标 `save.position` 与渲染浮点坐标 `$state.heroView` 分离，`tick()` 每帧推进 `updateTween()`，移动/点击/寻路统一走 `tryMove()` 的一格补间。修 `findPath()` 返回的「目标→起点」逆序被 `shift()` 当成正向取用，导致点击第一步瞬移到终点再倒走的问题（改 `pop()`），并给 `tryMove()` 加单格 `Math.sign` 保护。
- 主角朝向/动画（本轮）：`Hero.render()` 漏传 `sposition`，主角恒定显示精灵图左上角第 0 帧。补 `sposition={{ sx: heroFrame, sy }}`，`Floor.updateTween()` 按补间进度写 `$state.heroFrame` 切换行走帧，`sy` 取 `save.position.sy`（0 下/1 左/2 右/3 上）。
- 换层图块全错位（本轮，最关键）：diff 按 `props.key` 复用组件实例，`<Window>` / `<Floor>` / `<EventBlock>` 都没传 key，换层时整棵子树被复用，`Floor.onCreate` 不重跑 → `mapJSON` / `mapTerrainsData` 停留上一层，`blockRegistry` 登记的 key/图块整片错位（实测 MT3 有 69～77 个块 propVal 与地图对不上），楼梯因此触发不了，卡在第 2～3 层。修法：`<Window key={mapId}>`、`<Floor key={mapId}>`、`<EventBlock key={getKey(mapId,x,y)}>`，换层强制重建子树。修复后错位降到个位数，可连续换层直到 MT10。
- 事件先于移动（本轮）：原 `EventBlock.onClick()` 直接 `onZhuangji()`（点击图块主角不移动），`Floor.tryMove()` 也是先 `onZhuangji()` 再定 willMove（道具先拾取后走、敌人原地战斗不移动）。改为三入口统一寻路 + 补间：点图块经 `floorRef.interactBlock()`、点空地经 `onClickx()`、摇杆经 `tryMove()`，落格后由 `updateTween()` 的 `pendingInteract` 触发事件。墙/越界/寻路失败走 `Floor.tip()`（800ms 节流的 `message` 事件）弹提示且不移动；门保持门前判钥匙。主角渲染坐标在触发事件前精确落格，避免战斗弹窗打开瞬间视觉偏格。
- 存档层号丢失（本轮）：`gotoMap` 只改 `$state.mapId`，未同步 `$state.save.mapId`，导致任何层存档后读档都跳回初始 MT1（坐标/属性恢复但楼层错）。在 `loadMap` 回调里 `$state.save.mapId = mapId`，MT10 存/读实测正确回到 MT10。
- 小仙子对话崩坏（本轮）：`Talk.jsx` 在 `render()` 里写 `<Talk>` 自引用，打包成 `Talk is not defined`，对话一触发就崩；且监听签名写成 `($state, data, next)`，事件总线实际传 `(data, mixin, next)`，`this.talks` 拿到 mixin 而非文本数组。改为自包含对话框（逐句翻页、读完回调）+ 正确签名，并补 `onDestroy` 解绑。`EventBlock.runEvent()` 的 `if` 分支原先把 `this.event` 永久替换成分支数组，导致仙子多段条件对话错乱、重复触发只重放同一段，改用局部 `list/i` 游标并把 `talk` 当异步事件等读完再续链。`getItems` 原先只处理数组，仙子的 `{yellowKey:1,...}` 对象格式无效，补齐对象/数组两种格式与数量累加。补 `removeMapBlock` handler（MT4 小偷剧情用），并把初始层设为 MT0。
- 设置/统计面板未分化（本轮）：两者都只是 `createFloorListModal()` 生成的楼层列表。现 `Config.jsx` 改成声音/FPS/速度开关并接入 `Sound.setEnabled()` 与 `Floor.getStepMs()`；`Statistics.jsx` 改成真实属性与进度统计，新增 `save.settings` / `save.stats` 两个存档字段（旧存档由模板合并补齐）。
- Movie 空壳（本轮）：`Movie/index.jsx` 只 `return null`。现按 `map.movie` 帧数组渲染文字/图片，支持自动播放与点击推进，结束跳 `nextMapId`；新增示例地图 `MT_MOVIE.json`。
- 换层过渡帧残留图块（本轮）：`gotoMap` 原先把 `mapId` 置 null 再 `setTimeout` 恢复，过渡帧里旧层图块仍会注册进 `blockRegistry`。改为同步切层 + `mapEpoch` 递增 key + 清空注册表，旧层残留从实测的大量 key 降为 0。
- 补间线性（本轮）：`Floor.updateTween()` 用 smoothstep 缓动替代线性插值，速度改为可配置。

三项交互问题（本轮）：
- 换层 loading 不对（本轮）：`Loader.loadMap()` 只重置进度计数、从不把 `loading` 置 true，换层时画面停留在旧楼层而进度条不动。现在进入 loadMap 即 `loading=true`，成功/失败都正确复位，`Game.render()` 会切到 Loading 场景。
- 事件拒绝仍能上格（本轮）：`EventBlock.runEvent()` 原先忽略 handler 返回值，`onZhuangji()` 也没有明确的成功/失败语义。现在同步 handler 返回 `false` 会中止事件链并向上传递，`Floor.updateTween()` 据此退回发起交互时的起点；点击寻路中途的空格不再清掉 `pendingInteract`（顺带兼容 MT22 把否定分支写成 `false` 而非 `no` 的旧数据）。
- 事件链双重推进修复（本轮）：上一条改造时给通用 handler 的 `emit` 传了 `next`，而 `setSaveByStr`/`getItems` 等 handler 内部本来就会自己调 `next`，导致事件链被推进两次——点 MT0 仙子时 28 段对话触发两遍、标志位提前改写、三把钥匙发不下来。修复：通用分支保持原约定「不把 next 传给 handler、由 runEvent 统一推进」，仅保留返回 `false` 中止能力；异步续接仍只走 `battle`/`talk`/`removeBlock` 专用分支。`if` 分支存在时只把 `next` 交给内层分支，外层不再重复续接。实测：仙子对话只触发一次、翻完 28 句后钥匙各 +1，MT22 条件分支与「事件 false 不上格」回归通过。
- 怪物/NPC 帧动画（本轮）：此前 `EventBlock.render()` 里 `<Animate>` 被注释掉，图块恒定画 `sx=0` 静止不动；`Animate.jsx` 本身写的是 `style.sx`，而引擎 `Draw.drawImage()` 只读 `sposition.sx`，即使启用也不生效。修复：`transform()` 里把 `enemy` 笔误改为 `enemys`（mapping.dat 实际类型），并按类型设帧数（enemys/npcs=2、animates=4、其余=1）；`EventBlock.onCreate()` 用 `createLoop(0, maxTick-1, 1, 8)` 建实例帧驱动，`render()` 传 `sposition={{ sx: spriteFrames(), sy }}`。实测 MT1 怪物帧在 0/1 间交替、同格像素哈希出现 2 种值，两帧截图形态有可见差异，零异常。
- 怪物图鉴崩溃（本轮）：打开怪物图鉴时 `Uncaught TypeError: Cannot read properties of undefined (reading '$createElement')`。根因：`EnemyInfo.jsx` 的 `checkBattle()` 是普通函数，却在返回分支里用了 JSX（编译成 `this.$createElement`），而它在 `onCreate()` 里被直接调用，`this` 不是组件实例；当某怪物「预计损失血量 ≥ 主角当前血量」走进该分支就崩。修复：`checkBattle()` 只返回纯数据 `{ value, danger }`，红色高亮移到「损失」列的 `render()`（由 `Table` 用 `call(this)` 绑定实例，JSX 安全）。实测图鉴打开/翻页/关闭零异常，「损失」列正确显示数字与「-」，无 `[object Object]`。
- 第23层三分支命名（本轮）：`MT23e/s/w` 三张地图 `name` 原本都是「第23层」，右栏层名与提示完全无法区分。按 MT22 三岔路实际方向（左→w、右→e、下→s）把 name 改为「第23层·东/南/西」。层名行长于 4 字会在右栏 2.5 格文字区溢出，`OperationBar` 按字数自动切到 `16px 楷体`。罗盘列表仍用 mapId（`MT23e/s/w`）作跳转标识，不受影响。实测三图层名正确、截图无溢出、跳转与出层回 MT22 正常。
- 标题「继续」点不到（本轮）：`Select` 的选项用 `y*1.2` 浮点定位，而命中判定按 `Math.floor(gameY)` 取整，可见按钮上半格落空。改为整数行距后「开始」「继续」整框可点；无存档时点「继续」提示「没有找到存档」，有存档正常读档跳层。
- 状态栏防御（本轮）：调试时直接 `gotoMap` 到某层可能没有初始化存档，状态栏/统计面板读 `save.hero.lv` 抛错导致整帧渲染中断，取值改为空对象兜底。

右侧操作栏功能与命中校准（本轮）：
- 顶部两个占位按钮改为实际功能：`魔塔` 触发 `gotoTitle` 返回标题（可重新开始/继续/读档），`层名` 触发 `message` 显示「当前楼层：X（MTn）」，不再弹占位文字「啦啦啦」。
- 右栏与左侧状态栏的命中区校准：两栏原本用 `y=index*1.2+0.2` 浮点行距且行本身无 height，命中判定按 `Math.floor(gameY)` 取整，导致按钮可见高度的约 80% 点不到、`gy=1`/`gy=7` 出现死区。改为整数行距 `y=index` + `height:1`，9 个按钮各占一个整数格、连续无死区。
- 验证：每个按钮独立重载页面后逐格点击，`gy=1..9` 全部精确命中对应事件，零空档零串扰；端到端测通 MT0→MT5→存档→点「魔塔」回标题→点「继续」读回 MT5，全程零异常。代价是按钮视觉比原来略紧凑（底部空出约 3 格），以换取所见即所点。（注：该「整数行距」限制后来因命中改为像素级而解除，见下方「侧栏行距与底部对齐」。）

作弊模式 / 右键瞬移（本轮）：
- `EventStream` 启用 `ContextMenu` 映射并在画布上 `preventDefault()`，右键不会再弹浏览器菜单；`Floor.onContextMenu()` 挂在地图容器上，把逻辑坐标与渲染坐标直接落到目标整数格，清空正在进行的补间/寻路/待交互，不调用 BFS、不计步、不受墙阻挡。
- 落格后照常调该格 `EventBlock.onZhuangji()`，所以右键楼梯会换层、右键道具会拾取、右键怪物会开战；事件返回 `false`（如无钥匙）则退回起点。设置面板新增「作弊模式（右键瞬移）」开关，默认开启，旧存档缺字段时按开启处理，`save.settings.cheatMode=false` 后右键完全无效。
- 实测：右键远距空格从 `(6,10)` 瞬移到 `(6,5)`、右键墙格 `(0,1)` 可落位、右键楼梯 `(6,1)` 切到 MT1，步数始终 0；行走途中右键会打断旧路径并停在右键目标；关掉开关后右键不动、左键寻路正常；旧存档读档默认开启；右键侧栏/状态栏不误触发。仙子对话、换层 loading、事件拒绝、端到端主流程回归全通过，零异常。

战斗界面尺寸与布局（历史，后续已再改为 11×11 居中）：
- `Battle.jsx` 的 `styles.battle` 从 `width:16` 改为 `width:21`（宽 +5），高度保持 11（用户更正：底部不必 +1，问题只是背景没铺满）。
- 背景（本轮更新）：原先 `mota.jpg` 石墙图是 640×320（20×10 格），面板加宽后裁剪区超出源图、右侧露出下层操作栏文字，曾以 `spixelRatio={{swidth:20,sheight:10}}` 拉伸铺满；现在按用户要求改为**纯黑背景**（`bgColor="black"` + 2px 白色边框），不再依赖背景图，彻底避免源图尺寸问题。
- 内部元素按新宽度重新排布：VS 移到中线 `x=9.5`，右侧属性组 `x=10→12`，左右立绘在各自组内 `x=1→3` 居中，战斗消息行占满 21 宽、箭头 `x=8→10` 居中。
- 验证：canvas 直接导出确认纯黑背景+白边、无石墙纹理和竖排残字，左右属性组/立绘对称、VS 与战斗失败消息居中，零 console 异常。

战斗弹窗改版（最新）：`Battle.jsx` 面板改为 **11×11 格居中**（23×13 屏幕上 `x=6,y=1`，四周留白均匀），内部重排为「竞技区（怪物 / VS / 勇士）→ 两列属性 → 分隔线 → 结果文字 → 返回按钮」，全部落在面板边框内。人物抽帧修复：原来 `this.loop()` 的返回值从未用于绘制，两人都是固定帧；现在怪物按 `enemy.maxTick`（怪物为 2 帧）循环 `sx`，勇士按 4 列图集、固定 `sy=1`（朝左面对怪物）循环 `sx=0..3`，各自 `createLoop(..., 8)` 约每 130ms 切一帧。验证：`npm run build`；CDP 实测面板几何 `{x:6,y:1,w:11,h:11}`、两次采样中怪物帧 `1→0`、勇士帧 `1→3→2` 均在变化，结果页与返回按钮真实点击命中；战败拦截、全局交互、三个信息弹窗与物品弹窗回归全部零异常。

BUG 排查与修复（本轮）：
- **损坏槽位会让整个渲染停住**：`gameSlots` 里若残留 `{savedAt}` 之类缺 `save` 的对象，`SaveSlots.renderCard()` 读 `data.mapId` 抛异常，渲染循环中断。`save.js` 新增 `validSlot()`，`listSlots()`/`loadSlot()` 只返回结构完整的槽位；CDP 注入损坏槽位后打开读档弹窗，零异常。
- **连续覆盖同一槽位时截图可能回填旧图**：`SaveSlots.ensureShot()` 的 `img.onload` 闭包在 URL 变化后仍可能把旧图片写进 Loader；加 `this.shotCache[index] !== entry` 守卫，只让最后一次解码生效。
- **守门怪（DSL `enemy` 事件）战斗未结束就开门**：`EventBlock.runEvent()` 原先只有 `battle` 走异步分支，`enemy` 落在通用分支里被立刻 `next()`，导致 MT2 金卫士等 8 处事件在战斗进行中就把门移除，且 `battleCallback` 丢失。现在 `enemy` 与 `battle` 同样把 `next` 交给 `common.js` 的 handler，战斗结束才推进事件链。CDP 实测 MT2 `(9,7)` 金卫士：战斗打开时门仍在，胜利返回后才移除 `(8,8)`、`(10,8)`。
- 边界回归：`npm run build`；空存档「继续」、存档槽位与镜像、快速连续换层、战斗僵局、战斗中作弊、物品为 `null`、金币不足连续兑换、罗盘 27 层加载、MT23e 分区地图名，全部通过，零 console 异常 / 零 404。

怪物图鉴改为本层过滤（本轮）：
- `EnemyInfo.jsx` 原先 `dataSource` 取 `sprites.enemys` 的全部怪物；现按当前 `mapId` 读取地图 JSON，遍历 `mapTerrains` 与 `mapEvents` 的图块值，经 `mapping.dat` 解析后只保留 `type==='enemys'` 的名字，去重、按精灵行号 `sy` 排序后再取属性和战斗损失。组件被 diff 复用时 `render()` 检测 `sourceMapId` 变化自动重建，无怪物层显示「本层没有怪物」。
- 实测（无头浏览器截图）：MT0 显示「本层没有怪物」；MT1 只显示 8 种本层怪（绿头怪/红头怪/小蝙蝠/骷髅人/骷髅士兵/兽面人/初级法师/青头怪），MT2 只显示 2 种（金卫士/金队长），页码与图标行号正确，零异常。
- 表格显示（本轮）：`Table.jsx` 新增 `showHeader/headerStep/titleStyle`，按列 `title` 绘制居中表头；怪物弹窗传入 `showHeader headerStep={0.65} rowStep={0.78}`，表头显示「名字/生命/攻击/防御/损失」。同时把「损失」列 `height` 从 0.7 改回 1（引擎按 `size.height` 计算文字垂直居中，之前 0.7 让整列数字比其他列高一截），所有列恢复同高。无头浏览器截图确认表头与每行文字对齐、与底部按钮无重叠，零异常。

楼层选择弹窗（本轮）：
- `FloorListModal.jsx` 改为按地图 JSON 的 `name` 显示中文楼层名（序章 / 第1~22层 / 第23层·东南西 / 地下层）。地图 JSON 按需加载，`ensureFloorNames()` 用 `loader.loadJSON()` 补齐、`pendingFloors` 防重复请求，中文兜底函数避免先闪英文 id；点击改用独立 `mapId` prop，不再依赖显示文字。
- 布局按 `itemWidth=3 / itemHeight=0.8 / gap=0.2` 计算，`startX=(gridWidth-rowWidth)/2`，横向与纵向间隙统一为 0.2 格且整体左右居中，`gridY=1.45`、14px 字号。截图确认 27 层完整落在弹窗内、中文名不被边框裁切；直接调用点击处理器验证 MT1 跳转与关闭弹窗正常。

状态栏点击提示（本轮）：
- `StatusBar.jsx` 原先九行都只发 `message("属性")`，点哪一行都弹同一个模糊提示。现在每行带 `describe()`，实时拼出确切文案：等级：1 级 / 当前生命：1000 点 / 当前攻击力：10 点 / 当前防御力：10 点 / 当前经验：0 点 / 持有金币：0 枚 / 持有黄钥匙：0 把 / 持有蓝钥匙：0 把 / 持有红钥匙：0 把，控制在 5 格提示框宽度内。
- 实测渲染节点九条 data 全部正确，截图确认提示文字完整、可读、不溢出，零异常。

商店弹窗共用与连续兑换（本轮）：
- `Shop.jsx` 确认六个商店（3楼/11楼商店、5楼/13楼老人、钥匙买卖）共用一个组件，只按 `$state.shopId` 读对应 JSON；新增 `ensureShop()`，组件被 diff 复用时 `shopId` 变化会重读 JSON/文案，未加载的商店会按需 `loadShop()` 补齐，不再显示空白或上一家店。
- 购买选项保持弹窗打开，可连续兑换；成功提示「兑换成功！」、条件不足提示「条件不足，无法兑换」，只有「退出」按钮走 `closeShop` 关闭。说明文字下加一行「可连续兑换，点退出离开」提示。
- 实测：moneyShop1 连续购买两次数值正确且 `shopId` 不变；金币不足时文案正确且数值不变；切换到 moneyShop2 后标题/说明自动变为「11楼商店」；截图确认提示行与选项不重叠，零异常。

统计与设置弹窗重设计（本轮）：
- 两个弹窗统一视觉语言：12 格宽的深色卡片 + 金色标题栏 + 三条分区条 + 细分隔线 + 底部「返回」按钮。`Config.jsx` 分「声音/画面/操作」三区，开关改成独立的绿色「开/灰「关」按钮（宽度 2.5 格、带边框），行走速度从点击循环改为「慢/正常/快」三选一按钮，当前项金色高亮；底部提示「开启作弊后，右键地图可瞬移到该格」。`Statistics.jsx` 分「角色属性/随身物品/冒险记录」三区，标签左对齐、数值右对齐并统一金色高亮，带中文单位，不再用空格拼接造成错位；原先统计面板只能点遮罩关闭，现在也有「返回」按钮。
- 实现要点：style 直接赋给 Canvas 上下文，用 `fillStyle` 上色、`textAlign:left/right` 对齐；按钮自定义属性 `toggleKey`/`speedMs` 由事件冒泡传进 handler（`e.props` 为当前节点 props），`cancelBubble` 阻止误触遮罩关闭；`onSpeed()` 循环切换入口保留给外部调用。
- 验证：`npm run build` 通过；刷新截图确认两个面板标题/分区/数值/按钮完整、无重叠或裁切、整体居中；直接调用组件 handler 验证 bgm 开→关→开、速度 140→220→90（截图确认「快」金色高亮）、两个「返回」均正确关闭弹窗，零运行时异常。

全部弹窗风格统一（本轮）：
- 新增 `src/Game/ui/modal/theme.js` 集中定义颜色/边框/字号（`PANEL`、`PANEL_BORDER`、`BUTTON_BORDER`、`ACTIVE_BORDER` 等），`Config.jsx` / `Statistics.jsx` 改用共享主题。所有弹窗统一为 **深色卡片 + 金色标题栏 + 分区条 + 细分隔线 + 按钮化操作 + 底部「返回」**。
- `EnemyInfo.jsx`：11x11 卡片，标题栏内显示页码，分区条「本层出没」，表格列宽收到 10.5 格，上一页/返回/下一页三按钮同排；`FloorListModal.jsx`（罗盘）：标题栏 + 「全部楼层」分区条，27 项中文楼层横纵间隙统一 0.15 格，当前层金色高亮，底部返回；`ShopList.jsx`：标题栏 + 「可进入的商店」分区条，六个中文店名列表与返回；`Shop.jsx`：标题栏 + 「老板的话 / 可兑换」分区条，说明文字左对齐、选项框统一灰边、底部返回（连续兑换不变）；`Battle.jsx`：当时保持 21x11 与 x=1,y=1 布局，仅换成深色卡片、金色标题栏与金色数值，消息行失败时红色；此后已改为 11×11 居中并补上人物抽帧动画。
- 两个引擎语义坑：① `textAlign:"right"` 是以 `position.x` 为**文字右边缘向左延伸**，不是按 `size.width` 右对齐——统计数值改到 `x=10.75`、怪物页码改到 `x=10.4` 后才真正靠右且不与标题重叠；② 文字 view 若只给 `text` 不给 `size`，会继承父级 `textAlign:center` 且以起点为中心向两侧溢出——商店说明文字补 `size` 与 `textAlign:left` 后不再溢到左侧栏。
- 验证：`npm run build` 通过；无头浏览器逐张截图确认七个弹窗无重叠/裁切、风格一致；交互回归确认统计/设置/怪物/罗盘/商店/战斗的开关、翻页（0→1→0）、跳层（MT1→MT2）、连续兑换（500→475）与返回按钮均正确，零运行时异常。

侧栏行距与底部对齐（本轮）：
- `StatusBar.jsx` / `OperationBar.jsx` 的 9 个条目恢复 0.2 格间隙：用 `gap=0.2`、`firstY = (screen.height - 2) - (9 + 8 * 0.2) = 0.4`，行 y 依次为 0.4/1.6/2.8/4/5.2/6.4/7.6/8.8/10（相对 wrap 的 y=1），每行 `height:1`，最后一项底边落在绝对 y=12，恰好贴住底部蓝墙；顶部留 0.4 格呼吸空间。
- 旧结论「必须用整数行距否则点不准」已失效：引擎命中改为像素级（`EventStream.calcEvent()` 与 `Render` 共用 `getNodeOffset()`），小数行距能精确点击，`gameX/gameY` 只留给右键作弊等整格逻辑。
- 验证：`npm run build` 通过；CDP 读渲染树确认两栏行坐标与 `height:1` 完全一致；放大截图确认条目间有均匀 0.2 间隙、最后一项贴底；点击最后一项中心两次，「设置」正确开→关，零运行时异常。

存档 / 读档 6 槽位弹窗（本轮）：
- 右侧栏「存档」「读档」不再直接读写唯一存档，改为打开弹窗：`toggleSaveSlots` / `toggleLoadSlots` 两个事件挂在同一状态机上，互斥切换；标题页「继续」仍走原来的 `loadGame`，读最近一次存档的行为不变。
- `src/Game/utils/save.js` 新增 `gameSlots` 存储：`SLOT_COUNT=6`，`listSlots/saveSlot/loadSlot/clearSlot`。每个槽位 `{save, shot, savedAt}`；写槽位时同步写回 `game` 键（「继续」镜像），旧存档无需迁移。
- 打开存档弹窗前同步调用 `captureShot()`：把当前 `canvas` 降采样为 8×4.5 格的 JPEG data URL（约 14KB）存入 `$state.saveShot`，必须在弹窗渲染前抓，否则会截到遮罩。`SaveSlots.jsx` 把 data URL 解码为 `Image` 并注册进 Loader 的 `image` 表（`saveShot0..5`），按 `image` 属性绘制缩略图，同一槽位只解码一次。
- 弹窗沿用统一主题，18×12.2 卡片，2 列×3 行 6 张槽位卡：缩略截图、楼层中文名（地图 JSON name，缺则按 mapId 回退）、等级/生命、攻击/防御、金币与黄蓝红钥匙、保存时间；占据的槽位右上角有「清除」按钮。点击卡片直接存/读，点「返回」关闭。空槽读档提示「存档位 N 是空的」。
- `Modal.jsx` 新增可选 `hideClose`：存档/读档弹窗隐藏原先画在画布左上角的 X（会压在槽位缩略图上）；其他弹窗行为不变。`Floor.modalOpen()` 补 `showSaveSlots/showLoadSlots`，弹窗打开时暂停移动。
- 验证：`npm run build` 通过；CDP 实测开存档窗拿到 14471 字符的截图 data URL，写入槽位 1 后 hp=777 与截图均落地；改 hp=123 后从槽位读回 hp=777、楼层 MT0、弹窗自动关闭；空槽提示正确、零 console 异常。真实鼠标点击验证「读档」按钮开弹窗、点槽位卡读档、点「清除」删槽位均命中准确；标题「继续」仍读到最近存档。

全界面风格统一（本轮）：
- `theme.js` 从「弹窗专用」升级为全局视觉令牌：集中定义 `PANEL`（深色卡片/金色/浅灰文字/HUD 半透明底/遮罩）、三种边框规格（`PANEL_BORDER`/`BUTTON_BORDER`/`ACTIVE_BORDER`、开关专用 `ON_BORDER`/`OFF_BORDER`）和 11 级字号（`SMALL_FONT` 到 `HERO_FONT`）。所有新增或改造的界面只引用令牌，不再各自写死颜色/字号。
- 场景层：标题页取消红底、标题改金色大字、开始/继续按钮走统一的深色细边框 Select；加载页文字与进度条改深色轨道+金色填充；剧情滚动文字与过场 Movie 改深色背景、金色提示/浅色正文；`Modal` 遮罩与左上角 X 也接入主题。
- 游戏内 HUD 与提示：左右状态栏/操作栏数值统一金色、底色统一深色半透明；`Msg` 提示框、`Talk` 对话框、`FPS` 角标改成同一套半透明面板+细边框+浅灰文字；基础组件 `Select`/`Table`/`Scroll` 同步换主题色。
- 两个稳定性修复：罗盘加载楼层中文名时误请求 `Data/MT*.json` 造成 404，改回 `Maps/` 正确路径；真实点击回归发现商店选项的点击会冒泡到 Modal 遮罩，导致选完即关窗，`Select` 与 `ShopList` 的点击处理器补 `cancelBubble`，连续兑换恢复正常。
- 验证：`npm run build` 通过；无头浏览器对标题/加载/HUD/怪物/罗盘/商店/战斗/对话/消息/剧情/过场共 16 张截图逐一核对风格；交互回归确认开局、商店购买（money 100→75 且商店不关闭）、设置开关、战斗关闭、存档槽位读回（hp=1750）全部正确，零运行时异常。

随身物品弹窗（本轮 → 重排版）：
- 右栏「档案」按钮文案改为「物品」，事件 `toggleShowInventory` → `Inventory.jsx`。统计弹窗未删除，仍可从「关于魔塔」弹窗里的「角色档案」按钮进入。
- 只展示真正留在身上的三类：**剑 / 盾牌 / 特殊道具**。钥匙、宝石、药水、飞羽、钱袋等拾取即生效的消耗品不进物品栏；`wand0~wand2` 三把灵杖按 `items.dat` 的 `type=special` 归入特殊道具。
- 14 格宽卡片改**两列宽卡片**：每个道具有独立浅色底/细边框，图标 + 中文名 + 持有数量；未获得的灰显「—」，已获得的金色 `×N`。分区条左侧有金色竖条、右侧显示 `已收集/总数`，顶部补一行说明文字，底部统计细分为「剑 / 盾 / 特殊」。高度仍按内容动态计算（当前 14 件 → 11.36 格）。
- 剑/盾 id 写死在组件，特殊道具从运行时 `sprites.items` 按 `type=special` 自动收集，新增特殊道具只要改 `Sprite/items.dat` 就会自动进栏。
- 验证：`npm run build` 通过；CDP 塞入 23 种道具后截图确认只剩三组 14 件、消耗品零残留，空/满两种状态排版均清晰不溢出，底部统计「剑 3/3 · 盾 2/3 · 特殊 8/8」正确；真实点击「物品」按钮与返回按钮命中准确，零异常。

右栏三个信息弹窗（本轮）：
- 「魔塔」（顶部游戏名）不再直接回标题，改为打开 `About.jsx`「关于魔塔」：14×10 卡片，四行玩法简介（攀登/战斗/道具/存档与作弊）+ 两列冒险概况（等级生命攻防、金币击败数、探索楼层与时长）+ 动态称号（按击杀数：尚未启程/初出茅庐/小试牛刀/身经百战/塔中王者）。底部三按钮：「角色档案」跳统计、「返回标题」清全部弹窗后 `gotoTitle`、「返回」关闭。
- 楼层名不再只弹一句话提示，改为打开 `FloorInfo.jsx`「本层情报」：13×11.2 卡片，三组分区——本层情报（地图编号/当前坐标/地图尺寸/楼梯通往）、资源分布（怪物种类/道具种类/本层商店，均按 `mapping.dat` 与地图 JSON 实时统计）、冒险提示（怪物种类与楼梯指引）。「查看怪物」按钮直达本层图鉴。商店 JSON 按需加载，组件内补 `ensureShopData()` 避免本层商店一直显示「无」（MT3 实测显示「3楼商店」）。
- 右栏「档案」按钮后来按用户要求改为「物品」，打开 `Inventory.jsx` 随身物品弹窗（只显示剑/盾牌/特殊道具三类，消耗品不入栏；两列宽卡片布局）；角色档案仍可从「关于魔塔」弹窗进入。`Statistics.jsx` 标题栏右侧显示动态称号，算法抽到 `src/Game/utils/rank.js` 供两个弹窗共用。
- 事件：`mota.js` 新增 `toggleShowAbout` / `toggleShowFloorInfo`；`Game/index.jsx` 挂载两个 Modal；`Floor.modalOpen()` 补两个 flag，弹窗期间暂停移动。
- 验证：`npm run build` 通过；CDP 实测顶部「魔塔」/楼层名/「档案」三个右栏按钮真实点击命中，弹窗内「角色档案」→统计、「返回标题」→标题、「查看怪物」→图鉴三条跳转正确，零异常；MT0/MT3 情报弹窗截图确认数据真实、无溢出；既有开局/商店/设置/战斗/存档回归全部保持通过。

遗留项收尾（本轮）：

- 设置与统计面板分化（本轮）：`Config.jsx` 改为真正的设置面板——背景音乐/音效/FPS 显示开关、行走速度（慢 220ms / 正常 140ms / 快 90ms），写入 `save.settings` 随存档保存；`Statistics.jsx` 改为角色统计——等级、生命、攻防、经验、金币、钥匙、击杀数、步数、探索楼层数与游戏时长，数据来自 `save.stats`。`Compass.jsx` 仍是唯一的楼层跳转面板，由 `createFloorListModal()` 生成。
- Movie 场景实装（本轮）：`Movie/index.jsx` 从空组件改为数据驱动过场：地图 JSON 的 `movie` 数组按帧配 `text` / `image` / `duration`，自动播放、点击可提前推进，结束后跳 `nextMapId`（默认 MT0）。示例数据 `public/Maps/MT_MOVIE.json` 已加，未列入 `floors`，不影响正常流程。
- 行走补间缓动（本轮）：`Floor.updateTween()` 用 smoothstep（`p*p*(3-2p)`）替代线性插值，起步与落格更自然；速度改从 `save.settings.stepMs` 读取，`Hero` 仍只负责渲染，4 列行走帧继续按原始进度切换。
- 换层同步（本轮）：`gotoMap()` 不再 `mapId=null` + `setTimeout`，改为在 `loadMap` 回调里同步设置 `mapId` 并递增 `mapEpoch`，同时清空 `blockRegistry`；`<Window key={mapId}:{epoch}>` 保证同层重进也会重建。实测 MT0→MT1 后旧层注册 key 为 0 个。
- 战斗失败（早期已修，文档同步）：`Battle.jsx` 早已实现 hp 钳 0、显示「战斗失败」、点击后回 MT0 且血量为 1，README 旧条目已删除。
- 禁止攻击战败怪物（本轮）：新增 `src/Game/utils/battle.js`，`Battle.onClick()` 战败分支按 `battleBlockKey`（`mapId,x,y`）把怪物写入 `save.failedMonsters`（含名字与时间），并在 `closeBattle` 前先取出 key。`common.js` 的 `battle` / `enemy` handler 与 `EventBlock` 的 battle 分支统一拦截：弹「「怪物名」曾让你战败，无法再次攻击」并返回 `false`；`EventBlock.onZhuangji()` 把该 `false` 回传给 `Floor`，主角不会踩上怪物格。战败怪物在地图上灰显，`config.save.failedMonsters` 为旧存档补默认值。验证：MT1 绿头怪战败后重进 MT1，变强再点仍被拦截且无战斗弹窗、坐标不变；另一只红头怪可正常开战；存档/读档后标记保留，零异常。

仍未完成：

- `Hero` 自身不做寻路（已下沉到 `Floor.onClickx()` 的 BFS，属于设计取舍，不是缺口）。
- 战斗结算完成后主角不会自动踏上敌人格（现行流程是「先踏上敌人格再开战」，无需补做）。

---

## 7. 常用入口索引

| 想改什么 | 去哪里 |
| --- | --- |
| 屏幕尺寸、初始属性、资源清单 | `public/config.json` |
| 新增一层地图 | `public/Maps/MT*.json`，并把 ID 加进 `config.save.floors` |
| 新增道具 | `public/Sprite/items.dat` + `public/Data/mapping.dat` |
| 新增商店 | `public/Shops/*.json`，并把 ID 加进 `config.save.shops` |
| 战斗弹窗 | `src/Game/ui/modal/Battle.jsx`：11×11 居中面板、人物 `sx` 抽帧循环（`enemyFrames` / `heroFrames`）；战斗规则见 `calc()`；战败标记与拦截在 `src/Game/utils/battle.js` + `events/common.js` 的 `battle`/`enemy` handler + `EventBlock.jsx` 的 `runEvent()`/`onZhuangji()` |
| 地图交互规则 | `src/Game/ui/event/EventBlock.jsx` 的 `onZhuangji()` / `runEvent()` / `onClick()`（点击交回 Floor 寻路）；同步 handler 返回 `false` 时 `Floor.updateTween()` 退回交互起点 |
| 标题/商店选项命中与排版 | `src/Game/components/Base/Select.jsx` 用整数行距，避免浮点 `y*1.2` 与 `Math.floor(gameY)` 命中判定错位；`optionSize`（宽/高/字体/边框）控制选项框尺寸，选项文字按 `textAlign=center` + `textBaseline=middle` 居中，边框走主题令牌并在点击时 `cancelBubble`；`Shop.jsx` 商店选项框加宽 7 格 |
| 右侧操作栏/状态栏布局与命中 | `OperationBar.jsx`、`StatusBar.jsx` 用 `gap=0.2` + 动态 `firstY` 让 9 项贴底；引擎命中为像素级（`EventStream.calcEvent()` + `getNodeOffset()`），小数行距可精确点击；顶部「魔塔」→「关于魔塔」弹窗、「层名」→「本层情报」弹窗 |
| 6 槽位存档 / 读档 | `src/Game/utils/save.js` 的 `gameSlots` + `src/Game/ui/modal/SaveSlots.jsx`；截图在 `events/common.js:captureShot()` 中于弹窗渲染前抓取 |
| 全局事件 | `src/Game/events/*.js` |
| 关于魔塔 / 本层情报弹窗 | `src/Game/ui/modal/About.jsx`、`FloorInfo.jsx`；右栏顶部「魔塔」与楼层名触发 |
| 冒险称号 | `src/Game/utils/rank.js`（按击杀数分五级，关于弹窗与角色档案共用） |
| 随身物品弹窗 | `src/Game/ui/modal/Inventory.jsx`，只显示剑/盾/特殊道具（特殊按 `items.dat` 的 `type=special` 自动收集），两列卡片；右栏「物品」按钮触发 |
| 界面配色 / 字号 / 边框 | `src/Game/ui/modal/theme.js`（全局唯一令牌源；弹窗、场景、HUD、提示条共用） |
| 渲染与输入 | `src/Engine/core/Render.js`、`Draw.js`、`EventStream.js` |
| 触摸点按 → onClick 合成 | `src/Engine/core/EventStream.js` 的 `callback()`（点按判定 + 合成 click + 抑制浏览器重复 click） |
| 键盘控制（TODO） | `src/Engine/core/EventStream.js` 的 `KeyDown/KeyUp` 映射（已绑定 window，待接玩法） |
| 行走补间与点击寻路 | `Floor.jsx` 的 `updateTween()`（smoothstep 缓动，速度取 `save.settings.stepMs`）/ `onClickx()` / `interactBlock()` / `findPathTo()` / `pollPath()`；渲染坐标在 `$state.heroView`、动画帧在 `$state.heroFrame`、落格后事件在 `pendingInteract`；不可达提示 `Floor.tip()` |
| 作弊模式（右键瞬移） | `EventStream.js` 的 `ContextMenu` 映射 + 画布 `preventDefault()`；`Floor.jsx` 的 `onContextMenu()` 直接落格并清空补间/路径；开关在 `Config.jsx` 的「作弊模式（右键瞬移）」，默认开启，存于 `save.settings.cheatMode` |
| 主角朝向/动画 | `src/Game/ui/event/Hero.jsx` 的 `render()`（`sposition` 的 sx=帧、sy=朝向）；精灵图 `public/Image/Characters/hero.png`（4 行朝向 × 4 列帧） |
| 怪物/NPC 帧动画 | `src/Game/ui/event/EventBlock.jsx` 的 `transform()` 帧数表、`onCreate()` 的 `createLoop`、`render()` 的 `sposition.sx`；精灵图 `public/Sprite/enemys.png`（31 行×2 帧）、`npcs.png`（2 帧）、`animates.png`（4 帧） |
| 换层重建（避免图块错位） | `events/common.js` 的 `gotoMap()` 同步切层 + `mapEpoch` 递增 + 清空 `blockRegistry`；`Game/index.jsx` 的 `<Window key=mapId:epoch>`、`Window/index.jsx` 的 `<Floor key={mapId}>`、`Floor.jsx` 的 `<EventBlock key={getKey(...)}>` |
| 道具拾取计数 | `src/Game/events/item.js` 的 `getItem`（由 `src/Game/index.jsx` 注册） |
| 节点 diff 与生命周期 | `src/Engine/core/Node.js` |
| 罗盘楼层弹窗 | `src/Game/ui/modal/FloorListModal.jsx` 的 `createFloorListModal()`，现在只有 `Compass.jsx` 使用 |
| 设置面板 | `src/Game/ui/modal/Config.jsx`（声音/FPS/速度/作弊模式开关）+ `src/Engine/core/Sound.js` 的 `setEnabled()` + `save.settings` |
| 统计面板 | `src/Game/ui/modal/Statistics.jsx` + `save.stats`（击杀/步数/探索楼层/时长，分别在 `Battle.jsx`、`Floor.jsx`、`events/common.js` 中累加） |
| 过场电影 | `src/Game/ui/scene/Movie/index.jsx`，数据格式见 `public/Maps/MT_MOVIE.json` 的 `movie` / `nextMapId` |
| 图块键与障碍标记 | `src/Game/utils/block.js` 的 `getBlockKey()` / `markDestroyed()` |

## 代码优化记录

等价重构，不改游戏行为；每阶段 `npm run build` 通过，最终全链路实玩回归零异常。源码从 4262 行降到 3730 行（-532，约 12.5%）。

- 死代码与调试残留（第四轮）：清掉全部 `debugger` / `console.log` / `console.error`（现为 0 处），删除零引用的 `demo`、`Move.jsx`、`transform.js`、`Engine/const/box.js`（原件备份在 `.workbuddy/backup-optimization/2026-11-30/`）；删除未使用的 import、导出与大型注释废弃块，包括 `Hero.jsx` 里整套不可达的旧寻路实现、`EventStream.unbindEvents`、`Loader.loadMovie/loadImageNext/getLoaded`、三个弹窗各 58 行的重复副本。
- 重复逻辑抽取（第四轮）：罗盘/设置/统计曾合并为 `createFloorListModal()` 工厂（三者仅标题、宽度、网格偏移、关闭事件不同），本轮设置与统计已拆成独立面板，罗盘继续使用该工厂；`getBlockKey()` 统一 `String([mapId,x,y])` 与 `[mapId,x,y].join(",")` 两种键写法，`markDestroyed()` 合并两个移除 handler；`OFFSET_ALIGN` / `OFFSET_VERTICAL_ALIGN` 共享给渲染与命中判定（同时消除每节点每帧新建对象的开销）；`Draw.drawTextAt()` 合并两个逐字相同的绘制方法；`StatusBar` 九个条目改数据驱动；`Battle` 复用 `clone()` 并合并三处 `closeBattle`。
- 顺带修正的低风险问题（第四轮）：`Loader.loadMapping()` 补 `checkStatus()`（原本只剩 mapping 类资源时 `loading` 永不置 false）；`Progress` 在 `total=0` 时进度改 0 避免 NaN 宽度；`Engine` 的 config 加载失败不再用 `undefined` 进入 `init()`；`Title` 删除 dev 模式自动读档（此前换层时 mapId 短暂置空会让 Title 闪现并触发读档，把刚切好的层覆盖回 MT0）。

### 引擎健壮性优化（本轮）

实测基线：MT1 每帧约 345 次 `drawNode`，帧间隔 16.7ms（p90 16.8ms，垂直同步封顶），全树重建不是瓶颈，因此优先修正确性与兼容性。

- **浏览器检测**：`checkRunTime()` 由 `navigator.userAgentData` 改为能力检测，Firefox / Safari 不再被误拒。
- **事件总线**：`EventEmitter.off()` 找不到监听器时不再 `splice(-1,1)` 误删最后一个；新增 `once()`；`emit()` 遍历副本并隔离单个监听器异常；`off()` 支持按原函数反查 `once` 包装函数。
- **资源加载**：`Loader` 分离「进度代次」与「资源键请求代次」——首屏/换层重置进度，快速连点换层只让最后一请求落地；并发加载 6 个商店互不覆盖；商店加载不再把游戏闪切到 Loading。`loadImageByName()` 支持 `base/key` 参数（图集在 `Sprite/` 但资源键仍是 `enemys` 等 type），并去重；`drawBackgroundImage()` 缺图只补单张，旧代码调用无参 `loadImage()` 会重加载全部图片。`gotoMap` 失败给可见提示并消化 Promise。
- **渲染与命中**：新增 `Engine/utils/layout.js` 的 `getNodeOffset()`，`Render` 与 `EventStream` 共用同一套偏移换算；命中从 `Math.floor` 的整格坐标改为像素坐标（保留 `gameX/gameY` 给右键作弊），小数行距控件可精确点击。`createPattern` 按图缓存（实测切换后 30 帧内 0 次新建）；`drawLineGradient` 宽度改按屏幕尺寸计算。
- **生命周期与 diff**：`updateInstance()` 同时更新 `props` 和 `children`（Modal 等容器此前永远持有首次创建的旧子 vnode），并新增 `onUpdate(props, prevProps)`；`Shop.jsx` 改用 `onUpdate` 响应 `shopId` 变化，不再在 `render()` 里轮询。数组 diff 补上「新数组已消失的 key 要 destroy」，`onDestroy` 不再漏触发。
- **动画与循环**：`createLoop()` 改为按真实时间推进（interval 仍以 60fps 帧数为单位），高刷屏不再让怪物抽帧成倍加速；间隔 <1 保持逐次推进以兼容战斗箭头。
- **主循环**：`gameStart()` 加重入保护，`gameStop()` 真正停掉唯一一条 rAF 循环。

验证：三轮 CDP 无头浏览器回归全部通过——快速连点 MT0→MT1→MT2 最终停 MT2 且三层资源都在；6 个商店并发加载后列表显示中文标题；切换 shopId 触发 `onUpdate` 并换店；`createLoop` 约 133ms 推进一帧（与刷新率无关）；重复 `gameStart` 后再 `gameStop` 渲染计数不再增长；`off()` 误删、异常隔离、`once()` 均正确；地图加载失败有提示且无未捕获异常。截图确认地图/侧栏/精灵正常，零运行时异常。

### 第二轮 BUG 排查（本轮）

按引擎 / 游戏逻辑 / 界面三层交叉审查，修复以下确认可达的真实缺陷（不是风格问题），全部经 `npm run build` + CDP 无头回归，零运行时异常：

- **引擎绘制状态栈泄漏**：`Draw.drawBackgroundImage()` 的缺图分支漏了 `restore()`，外层 `drawNode()` 的 `restore()` 反而弹出这里的 `save()`，导致每帧背景节点绘制状态栈失衡、`fillStyle/globalAlpha` 污染后续节点。改为 `try...finally` 保证配对。
- **加载失败永久卡死**：`Loader.loadImage()/loadSprite()` 的图片失败路径是空 catch，`loaded` 追不上 `total`，`loading` 永远为 true 卡在加载页。失败时也推进进度计数（错误由 `loadImageByName()` 内部上报）。
- **一帧异常永久停帧**：`Engine` 的 rAF 回调若抛错则 `next()` 不执行，循环终止且 `$running` 仍为 true，重入保护又拒绝 `gameStart()` 重启，只能刷新页面。改为 `try...finally` 保证续帧，`reportFrameError()` 对相同错误节流上报。
- **事件队列重复触发**：`EventStream.runEvents()` 先派发后清空，处理器抛错时队列不清，下一帧重复派发（一次点击可能连续购买两次）。改为先取出再清空；`runEvent()` 就地隔离单个处理器异常，不中断冒泡链。
- **key=0 被当无 key**：数组 diff 两处用 `props.key || i`，数字 key=0 被回退成下标，位置一变就错误销毁重建组件。改用 `??` 保留 0。
- **通关/序章剧情出口失效**：`ScrollText.onClick()` 无条件 `emit("startGame")`，忽略地图 `events`——MT_END 配的 `gotoTitle`、MT_START 配的 `loadMap→MT1` 全不执行，通关点继续会清空整局存档从头再来。改为按 `events` 顺序分发（异步事件交 next 续接），无出口时回标题兜底。`Movie` 空 `movie:[]` 会黑屏卡死，改为渲染可点击的继续按钮跳 `nextMapId`。
- **对话期间可移动**：`Talk` 把对话状态存在实例上，`Floor.modalOpen()` 不含对话标志，玩家能边看剧情边走开，事件链的 `next` 在错误位置续接（仙子剧情赠送的钥匙会丢）。`Talk` 维护 `$state.talking` 并纳入 `modalOpen()`，监听 `gotoMap/gotoTitle` 在换层时静默清理，避免标记残留冻结地图。
- **对话盒遮挡弹窗按钮**：`Talk` 排在 `renderModal()` 之后渲染，命中判定取最后节点，对话框盖住弹窗底部「返回」按钮导致点不动。调整 `Game/index.jsx` 渲染顺序，`Talk` 移到 Modal 之前。
- **终局 Boss 可直接走过**：`EventBlock.onZhuangji()` 只认 `type==="enemys"`，`boss` 类型（MT24 魔龙/血影）直接 return true 放行，玩家踩过去不发生战斗。`boss` 与 `enemys` 统一走战斗链并补两帧动画。
- **图鉴损失多算一次反击**：`EnemyInfo.checkBattle()` 用 `floor(hp/单次伤害)` 算怪物反击次数，战斗是勇士先手交替出手，整除时多算一次、把能打的怪误标致命。改用 `ceil(hits)-1`。

验证：CDP 三轮回归全部 `problems: []`——单帧异常后 rAF 继续推进（n=37）、异常监听器不阻断后续、事件队列异常后清空、通关点继续回标题且 hp/金币保留、序章点继续进 MT1、对话开/读/换层清理 talking 全对、MT24 魔龙触发战斗弹窗、损失计算整除不多算、弹窗与对话渲染顺序正确，零运行时异常。

遗留（未改，需确认设计意图）：钢门（86）/特殊门（85）在 `onZhuangji()` 里没有开门逻辑（圣水 `holyWater` 道具存在但全项目无使用处），点按寻路会把它当障碍绕行、无法踏上。因不确定钢门是否需要圣水开启、贸然禁止进入可能阻断关卡流程，暂保留观察。

### 战斗画面细节调整（本轮）

- **勇士朝向**：战斗竞技区里勇士原本 `sy=1`（侧身朝左），改为 `sy=0` 正面朝下，与正面朝向玩家的怪物对视更自然；朝向定义与地图一致（0=下 1=左 2=右 3=上）。
- **怪物属性左对齐**：左列 `renderProperty(enemy, 'right')` 改为 `'left'`，名称与生命/攻击/防御数值统一左对齐，和右列人物列风格一致。
- **人物名称兜底**：`save.hero` 没有 `name/cnName` 字段，人物列名称原本空白；`renderProperty()` 的名称取值加 `|| '勇士'` 兜底。

验证：`npm run build` 通过；CDP 在 MT1 打开绿头怪战斗截图确认——勇士正面朝下、两列数值均左对齐、人物名称显示「勇士」，无布局异常。

### 战斗预判与快速战斗（本轮）

- **打不过不再开战**：新增 `src/Game/utils/battle.js` 的 `predictBattle()`，按「勇士先手、双方交替出手、杀怪需 N 刀但怪物只反击 N-1 次」预估耗血。`battle`/`enemy` 两个战斗入口统一走 `startBattle()`：攻击破不了防，或预估掉血 ≥ 当前生命时，弹出提示并返回 `false`——战斗面板不出现，主角也不会踩上怪物格，事件链不再推进，且不错误标记战败。
- **快速战斗设置**：设置面板「操作」区新增「快速战斗（跳过战斗面板）」开关，默认关闭（旧存档兼容默认 false），`public/config.json` 同步补默认值。面板高度适配到 9.7，提示文案与返回按钮下移，无重叠。
- **直接结算**：开启快速战斗后，`settleBattle()` 直接扣掉预估耗血、发放金币/经验、累计击杀数，随后立即续接后续事件（如清掉怪物格），并提示「快速战斗：击败XX，获得N金币、N经验」。结算规则与常规战斗面板完全一致。

验证：`npm run build` 通过；CDP 15 项回归全 PASS——生命不足/破不了防均弹提示且不进战斗不掉血不移动、关闭开关仍弹面板且不立即结算、设置面板开关真实生效、快速战斗 hp 1000→950（绿头怪预估反击 5×10）、金币经验击杀各 +1、怪物格清除、战斗状态清理，零运行时异常。

### 随身物品分组与图标裁切（本轮）

- **剑 + 盾牌合并为「装备」**：`Inventory.jsx` 的 `CATEGORIES` 把 `sword1/3/5` 与 `shield1/3/5` 合成一个「装备」分组（6 件，两列 3 行），底部统计同步改为「装备 x/6」，面板高度随之从约 11.4 缩到 9.8，仍完整容纳返回按钮。
- **图标只显示左上角 1/4**：`drawImage()` 默认把 `size`（0.62 格 ≈ 20px）当作图集源裁切尺寸，而 `items.png` 每格是 32×32，所以每只图标只截到左上角约 1/4。给图标节点补 `spixelRatio={{ swidth: 1, sheight: 1 }}`，按完整 32×32 取源格再缩放到 0.62 格显示。

验证：`npm run build` 通过；CDP 打开物品弹窗截图确认——分组只剩「装备 / 特殊道具」，剑盾与特殊道具图标均为完整图案，底部显示「已收藏 12/14 件 装备 6/6 特殊 6/8」，无溢出/重叠/截断，零运行时异常。

### 状态栏 / 操作栏上下等距留白（本轮）

- `StatusBar.jsx` 与 `OperationBar.jsx` 原先按「最后一项贴底墙」计算 `firstY`，导致底部 0 留白、顶部约 0.4 格留白，视觉不居中。改为在可用高度（y=1 到底墙 y=12，共 11 格）内垂直居中：`rowsHeight = 条目数 + (条目数-1)*0.2`，`firstY = (usableHeight - rowsHeight) / 2`。9 个条目时顶部、底部各留 0.2 格，条目间距仍为 0.2 格。

验证：`npm run build` 通过；CDP 截图确认两栏上下留白对称；像素命中回归 4 项 PASS（状态栏首/末行仍触发「等级：1 级」「持有红钥匙：0 把」，操作栏首/末行仍触发关于/设置），零运行时异常。

### 操作栏「怪物」改为「洞察」（本轮）

- `OperationBar.jsx` 右栏第三项文案由「怪物」改为「洞察」，仍绑定 `toggleShowEnemyInfo`（打开本层怪物图鉴），图标与位置不变。

验证：`npm run build` 通过；CDP 回归 3 项 PASS——右栏第三行命中事件仍是 `toggleShowEnemyInfo`、右栏文案序列为「魔塔 / 第1层 / 洞察 / 罗盘 / 商店 / 物品 / 读档 / 存档 / 设置」且不再出现「怪物」、零运行时异常；截图确认「洞察」两字完整显示无溢出。

### 23 层支线按灵杖命名（本轮）

第 23 层实际有三条支线（MT22 的三个入口 value=87 通向）：南（MT23s，主线，通往地下层 MT24）、西（MT23w，藏**炎之灵杖**）、东（MT23e，藏**心之灵杖**）。原来的「第23层·东 / 第23层·西」既和实际内容无关，也与南支线重名混乱。

- **地图数据**：`public/Maps/MT23e.json` → `第23层 心`，`MT23w.json` → `第23层 炎`（MT23s 本就是「第23层」）。
- **统一命名出口**：新增 `src/Game/utils/floorName.js`（`getFloorName` / `fallbackFloorName`），把 23 层三条支线的命名集中在一处；`OperationBar`（右栏楼层名）、`FloorListModal`（罗盘列表）、`SaveSlots`（存档槽位楼层）、`FloorInfo`（本层情报标题与「楼梯通往」）都改为走它，避免各弹窗各写一份中文名后互相漂移。
- **文案同步**：操作栏「怪物」已改名「洞察」，`FloorInfo` 的提示与「关于魔塔」里的说明相应改成「洞察」。

验证：`npm run build` 通过；CDP 回归 8 项 PASS——MT23w/MT23e/MT23s 右栏分别显示「第23层 炎 / 第23层 心 / 第23层」、本层情报标题与「楼梯通往」一致、罗盘列表含新名且不再出现「·东/·西」、提示改为「点右侧「洞察」」，零运行时异常；截图确认右栏「第23层 炎」完整显示不截断。

### 设置默认禁用作弊 / 关于弹窗精简 / 本层情报精简 / 标题页高亮继续（本轮）

- **新建游戏默认禁止作弊**：`public/config.json` 的 `save.settings.cheatMode` 改为 `false`，`Config.jsx` 的 `getSettings()` 默认值与旧存档兜底同步改为 `false`。右键瞬移需要玩家主动在设置里开启，作弊是特权而不是默认状态。
- **关于魔塔弹窗精简**：删除「角色档案」按钮，并把角色档案与冒险概况**合并**为一个「冒险概况」区块，只保留左侧状态栏**没有**的统计项（击败怪物 / 行走步数 / 探索楼层 / 游戏时长），删除等级、生命、攻击、防御、金币等与状态栏重复的字段。面板高度 10→9.2，按钮由三个变两个并居中。`角色档案` 弹窗（`Statistics.jsx`）唯一的入口就是这个按钮，删按钮后会变成打不开的死代码，一并删除（含 `toggleStaticList` 事件、`showStatistics` 状态与 `Floor.modalOpen()` 里的引用）。
- **本层情报删除「楼梯通往」**：该行的逻辑是 `findExit()`——扫描本层 `mapEvents` 里所有 `type === "loadMap"` 的事件，取其 `data.mapId`，排除当前层和 `MT0`（序章），去重后取**第一个**并显示成「名称（ID）」，本质是「本层楼梯能走的下一层」。因为它只认第一个 `loadMap` 目标、分支层会显示错、信息也和右侧罗盘重复，直接删除该行与 `findExit()`，提示文案改为中性的补给建议，面板高度 11.2→10.5、各区块行距收紧。
- **标题页有存档时高亮「继续」**：`save.js` 新增 `hasAnySave()`（检查最近存档镜像或 6 个槽位任一非空）与 `latestSlot()`；`Title/index.jsx` 据此设置 `Select` 的默认选中项。由于标题组件在标题页停留期间不会被重建（diff 复用实例，`onCreate` 不再执行），改为在 `render()` 里按 500ms 节流刷新，`Select` 新增 `onUpdate` 支持受控同步 `activeIndex`。同时 `loadGame` 事件在最近存档镜像缺失时回退到最近写入的槽位，保证「高亮继续」与「点得动继续」始终一致。
- **弹窗状态集中清理**：原先只有「关于魔塔」的返回标题按钮会自己清一遍弹窗状态，通关回标题等路径会让弹窗残留在标题页上。现在 `gotoTitle` 事件统一重置全部弹窗开关，About 只负责触发事件。

验证：`npm run build` 通过；CDP 专项 18 项 + 全功能回归 14 项全部 PASS——新游戏作弊为关且设置面板显示「关」、作弊关闭时右键不瞬移/开启后可瞬移、关于弹窗无角色档案与重复属性且保留四项独有统计、本层情报无「楼梯通往」且排版无空洞、有存档（含仅槽位有存档）时标题页高亮「继续」（金底金字）、无存档时高亮「开始」、镜像缺失时「继续」能回退加载槽位、序章/换层/战斗面板/存读档/商店/洞察/物品/罗盘全部正常、零运行时异常。

### 标题页选项间距 0.3 / 序章仙子对话重复（本轮）

- **标题页「开始」「继续」间隔 0.3 格**：`Select.jsx` 的 `optionSize` 新增 `gap`（单位：格），渲染时行距由「按下标递增、行距恒为 1」改为「框高 + gap」。`Title/index.jsx` 传 `gap: 0.3`（框高 1 → 行距 1.3，两框之间空 0.3 格）；`Shop.jsx` 传 `gap: 0.15`（框高 0.85 → 行距仍为 1.0，商店排版不变）。命中判定本来就是像素级的（`EventStream.calcEvent` 按画布坐标比对矩形），小数行距既能精确点到，也不会出现「看得见点不到」。
- **序章仙子对话不再重复**：根因**不在事件执行器**，而在地图数据——`public/Maps/MT0.json` 仙子（5,9）的事件链把兜底句 `talk ["仙子：勇敢地去吧，勇士！"]` 写成了与三个 `if` **同级**的无条件事件，而 `EventBlock.runEvent` 是线性顺序执行，28 句长对话翻完后紧接着又弹兜底句。执行器本身（局部游标 + `talk` 异步续链 + 分支递归回外层 `next`）经代码走查与运行验证均无重复触发缺陷。
  修法：把三个 `if` 串成嵌套 `no` 分支——首次相遇（`flags.fairy`）→ 十字架（`items.cross:-1`）→ 灵之杖（`items.sss:-1`），兜底句只在三者**都不满足**时出现。对话文本逐字节未改（CRLF 换行、`\n` 转义、全部台词逐条比对一致），只重排结构与缩进；地图其余数据零改动。

遗留（未改，与本轮改动无关）：仙子第三个分支的条件 `items.sss:-1` 引用的道具 id `sss` 在 `public/Sprite/items.dat` 中并不存在（灵之杖实际是 `wand0/wand1/wand2`），该分支在当前数据下不可达；因不确定原版意图（是否该触发、是否该消耗灵杖），保持原样待确认。

验证：`npm run build` 通过；CDP 回归 15 项 PASS——标题页「开始」矩形 y=8/高 1、「继续」矩形 y=9.3/高 1，间距 0.3 格；真实鼠标点击空隙处不触发任何选项、点「继续」框内触发 `loadGame`；仙子首次对话只触发 **1** 段 talk（28 句）且不再追加兜底句，`flags.fairy=-1`、三把钥匙入包；第二次（无十字架）只出现 1 句兜底；带十字架时出现 8 句十字架分支且十字架被消耗（-1→0）；之后再对话回到 1 句兜底；商店弹窗选项行距仍为 1.0 格；零运行时异常。

### 移除虚拟摇杆 / 触摸与鼠标统一 / 键盘支持 TODO（本轮）

- **移除虚拟摇杆**：原摇杆是 `public/index.html` 里的纯 DOM 覆盖层（`#joystick` 元素 + CSS + 一段 pointer 事件脚本），拖动后把屏幕方向向量写入 `$state.joyDir`，再由 `Floor.pollJoy()` 每帧轮询驱动 `stepByJoy()` → `tryMove()` 逐格移动。本轮把这条链路整体删除：HTML 中的摇杆元素/样式/脚本、`Floor.jsx` 的 `pollJoy()` / `stepByJoy()`、`$state.joyDir` 状态，以及各处提及摇杆的注释。`tryMove()` / `startStep()` / `pollPath()` 保留——它们是 BFS 寻路行走链路的组成部分。
- **移动端改用触摸，桌面端用鼠标，两者手感一致**：原先移动端靠摇杆连续推格子，桌面端靠鼠标点按寻路，是两套交互。本轮在引擎层把两者收敛成同一个 `onClick`：`EventStream.callback()` 对触摸做点按识别——`touchstart` 记录起点与时刻，`touchend` 时若位移 ≤ 12px 且按住 ≤ 600ms，判定为一次点击，合成 `{ type: "click", name: "onClick", canvasX/canvasY, gameX/gameY }` 事件推进同一套像素级命中判定与派发；滑动（位移过大）或长按（超时）不触发点击。这样所有交互组件（地图寻路、图块、弹窗按钮、对话翻页）只写一套 handler，移动端与桌面端行为完全相同。
- **重复点击抑制**：浏览器在 `touchend` 之后通常还会补发一次合成 `click`，同一次点按触发两遍会让「开门扣两把钥匙」这类操作出错。引擎用「时间接近（< 800ms）**且**位置重合（≤ 16px）」双重条件识别并丢弃，只在位置重合时才拦，避免误伤触屏笔记本上紧接的真实鼠标点击。
- **移动端页面不再被触摸带动**：画布加 `touch-action: none` 与 `user-select: none`，`viewport` 加 `maximum-scale=1, user-scalable=no`，触摸事件一律 `preventDefault()`——页面不滚动、不双击缩放、不触发长按菜单与文本选择。
- **键盘支持标记为 TODO（本轮不实现玩法）**：引擎已把 `KeyDown/KeyUp` 映射成 `onKeyDown/onKeyUp` 并绑定到 `window`，但键盘事件没有坐标、会被直接派发到根节点，目前没有任何组件声明这两个 handler，按键不影响游戏。接入点注释写在 `EventStream.js` 与 `Floor.jsx`：根 view 上声明 `onKeyDown`，按 `e.code` 分派方向键/WASD → `Floor.tryMove(dx, dy)`，Enter/空格 → 触发当前控件的 `onClick`。

验证：`npm run build` 通过。CDP 回归三组全部 PASS——
- **横屏 13 项**：摇杆 DOM/CSS/`joyDir` 均已消失、鼠标点「开始」进游戏、触摸点按地图主角移动 `(6,10)→(6,9)`、鼠标点按移动 `(6,9)→(5,9)`、**触摸一次只派发 1 次 click（无重复触发）**、键盘事件不破坏游戏状态、9 个弹窗开关正常、`canvas touch-action: none`。
- **竖屏 8 项**（iPhone 12 尺寸 + 触摸模拟）：`rotateZ(90deg)` 布局生效、触摸点「开始」进游戏、竖屏触摸点按地图主角移动、**触摸一次只派发 1 次 click**、**滑动（touchmove）不触发点击**、触摸后页面未滚动、零运行时异常。
- **弹窗触摸 7 项**：触摸点对话区可翻页且不误关、触摸遮罩关闭「关于」弹窗、触摸操作栏「洞察」打开图鉴、零运行时异常。
- **全功能综合回归 20 项**：新游戏/换层/快速战斗击杀与图块移除/楼梯换层/拾取道具/9 个弹窗/商店/存读档/仙子对话与冻结释放全部正常，零运行时异常、零 `console.error`。


### 撞 NPC / 撞门：人物不移动 + 开门动画 + 洞察只显示存活怪物（本轮）

- **撞到 NPC 人物不再走上去**：`Floor.tryMove()` 原来把 NPC 归入「道具/敌人/楼梯」的通用分支——先 `startStep()` 走到该格、落格后才触发 `onZhuangji()`，于是主角会站到仙子身上。现在新增「实心交互块」判定（`src/Game/utils/block.js` 的 `isSolidBlock()`）：NPC 与需要钥匙的门都是实心块，撞上去**立刻**触发交互并 `return false`，人物停在相邻格。对话照常触发，但人物一步都不会动。
- **撞黄门先判钥匙**：`EventBlock.onZhuangji()` 的 terrains 分支改为走 `tryOpenDoor()`——有钥匙则扣 1 把、播 `door.mp3`、启动开门动画；没钥匙则弹「你没有黄色钥匙」。两种情况人物都不移动（撞门停在门前，不踩门格）。
- **开门动画**：`public/Sprite/animates.png` 内置 6 种门各 4 帧（门逐渐收窄变透明），此前项目完全没用过。`EventBlock.render()` 在动画期间改画 `animates` 图集、`sposition.sx` 取帧号（0→3），`sy` 取该门在 animates 中的行号（黄门 4 / 蓝门 5 / 红门 6）。第一帧与 `terrains` 里的静态门像素完全一致，切换无跳变；动画播完（360ms）才 `removeBlock` 把门摘掉，期间门仍然实心。`onDestroy` 兜底在换层时立即 `removeBlock`，避免「钥匙扣了门却还在」。
- **钢门 / 特殊门保持旧语义**：`steelDoor`、`specialDoor` 没有钥匙逻辑，走原有的「事件通过才走上去」分支（MT10 的钢门 `removeSelf`、MT23s 的特殊门 `loadMap` 依赖此行为），不改动。
- **洞察只显示还活着的怪**：`EnemyInfo.rebuild()` 原来直接扫描原始地图数据，已击杀的怪仍然列出。现在逐格判断该格是否还存在（未被 `removeBlock` 摘掉、也未被标记为已击杀），同种怪只统计仍存活的数量，并新增「数量」列。
  - 新增击杀记录 `save.killedMonsters`（`src/Game/utils/battle.js` 的 `markBattleKilled`）：普通地形怪击杀后会被 `removeBlock` 摘掉自身格（`mapsDestroyTerrains` 有标记），但**守门怪的事件链只移除别的格**（开门），自身格仍留在地图上——全项目共 8 处这种怪（MT13 冥队长、MT14 中级卫兵、MT19 红王、MT2 黄金骑士、MT4 红蝙蝠、MT7 白王、MT21 吸血鬼），必须单独记录才能判定「已死亡」。战斗胜利处（`Battle.jsx` 与快速战斗 `common.js`）统一写入。
- **存档模板**：`public/config.json` 的 `save` 增加 `killedMonsters: {}` 字段。

验证：`npm run build` 通过；CDP 回归全部 PASS——
- **事件语义 16 项**：撞仙子停在 (6,9) 且对话触发、撞黄门无钥匙弹「你没有黄色钥匙」且不移动、有钥匙扣钥匙+动画启动+动画结束门移除、门开后可走过门格、撞墙不移动并提示「前面是墙，无法通过」、空地行走/楼梯换层/道具拾取不受影响。
- **门动画渲染链路**：引擎层 `Draw.drawImage` 采样确认门格先画 34 帧 `terrains@(sx0,sy5)` 静态门，随后切到 `animates` 的 `sy=4` 行、`sx` 依次 0→1→2→3 走完 4 帧；画布像素级统计门格不透明像素 **1006 → 697 → 509 → 380 → 0**，逐帧收缩消失。
- **红/蓝/钢门**：MT16 红门无钥匙提示「你没有红色钥匙」、有钥匙扣钥匙且动画 `sy=6`；MT13 蓝门提示「你没有蓝色钥匙」、动画 `sy=5`；MT14 钢门不误用钥匙逻辑。
- **洞察**：MT1 击杀前「绿头怪x3 / 红头怪x1 / 小蝙蝠x1 / 骷髅人x2 …」，杀掉 3 只绿头怪后该条整条消失；MT13 守门怪 + 地形怪各杀一只后「冥队长」由 x2 变为整条消失，其余怪种数量不变。

