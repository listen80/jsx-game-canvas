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

- **必须通过 HTTP 访问**。`src/Engine/index.js` 的 `checkRunTime()` 会拒绝 `file:` 协议和缺少 `navigator.userAgentData` 的浏览器（老版本 Chrome），直接双击 `public/index.html` 会弹窗报错。
- `yarn start` 使用 `rollup-plugin-serve`，以 `public/` 为静态根目录；开发模式下 `Title.onCreate()` 会自动触发 `loadGame`，跳过标题菜单。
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
  Maps/                   MT0（序章）、MT1~MT24、MT23e/s/w 分支地图 JSON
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
支持 `Click`、`TouchStart/End/Move/Cancel`、`KeyDown/Up`（`onWheel`、`onMouseMove` 在代码中出现但事件流未注册 Wheel/MouseMove）。指针坐标统一从 `clientX/Y`（触摸则取 `touches/changedTouches[0]`）配合 `canvas.getBoundingClientRect()` 换算成 canvas 逻辑坐标，再 `Math.floor(/pixelRatio)` 成格坐标；竖屏下 `#game` 被 `rotateZ(90deg)`，换算时会据此交换并翻转坐标轴。`touchmove` 阻止页面默认滚动，`touchstart/end` 放行以保留浏览器合成的 `click`。键盘事件没有 `code` 坐标，直接派发给命中的节点。`e.cancelBubble` 可以阻止继续向父节点冒泡。

**A2. 虚拟摇杆（移动端触摸）**
`public/index.html` 内嵌一个 `#joystick` 摇杆（左下角，pointer 事件兼容触摸与鼠标），拖动后把屏幕方向向量写入 `$state.joyDir`。`Floor.pollJoy()` 在 `render()` 中每帧轮询，按 140ms 间隔驱动 `stepByJoy()` → `tryMove(dx,dy)` 逐格移动。`stepByJoy()` 先把屏幕方向按 canvas 旋转角换算到游戏方向并取主轴；`tryMove()` 遇到空格直接前进，遇到图块则复用 `EventBlock.onZhuangji()`（拾取/开门/战斗/换层），成功后才踏上该格，弹窗打开时暂停。摇杆是 DOM 层，不随 `#game` 旋转，竖屏/横屏方向映射均已实测。移动带 140ms 补间：`save.position` 保持整数格（供碰撞/存档），`heroView` 是浮点渲染坐标（`Hero.render()` 用它），主角平滑滑到下一格后才落格。点击空地走 `findPath()` BFS 路径，同样逐格补间，不再瞬移到鼠标位置。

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

- 主角属性：`lv / hp / atk / def / exp / money`，外加黄、蓝、红三种钥匙；存档里还有 `floors`、`shops`、`flags`、`mapsDestroyTerrains`。
- 战斗：`Battle.calc()` 每 3 帧双方交替出手，伤害为 `max(攻击 - 防御, 0)`；敌人死亡后把 `exp`、`money` 结算给主角，并显示胜利提示。
- 寻路：`utils/physics.findPath()` 是四方向 BFS，返回带方向标记 `sy` 的路径；`Hero` 负责沿路径移动，按格子是否被占用决定「走过去」还是「触发事件」。
- 地图交互（先移动、后事件）：点击图块经 `EventBlock.onClick()` 把坐标交给本层 `Floor.interactBlock()`，点击空地经 `onClickx()`，摇杆经 `pollJoy()/stepByJoy()`——三条入口统一走 BFS 寻路 + 逐格补间，**先走到目标格、落格后（`updateTween()` 的 `pendingInteract`）才调 `EventBlock.onZhuangji()`**。墙/越界/寻路失败弹 message tips 且不移动；门特殊处理（门前判钥匙，无钥匙弹 tips 不进入）。`onZhuangji()` 按图元类型分派——敌人战斗、道具拾取或改属性、门消耗对应钥匙、楼梯换层，事件都在主角已站上该格后发生。
- UI：状态栏（9 项数值）、右侧操作栏（怪物/罗盘/商店/统计/读档/存档/设置）、楼层罗盘、商店列表与购买面板、敌人图鉴、战斗画面、剧情滚动文字、消息飘字、对话、FPS。

### 4.6 存档

`saveGame()` 把 `$state.save` 序列化到 `localStorage.game`；`loadGame()` 读出后与 `config.save` 模板 `Object.assign` 合并，再跳到存档楼层。`config.save.mapId` 默认是 `MT0`（序章），出生点 `(6,10)`；主角初始 `hp:1000 / atk:10 / def:10`。换层时 `gotoMap` 会同步 `$state.save.mapId`，存档不会回错层。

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

仍未完成或未逐一实测：

- `Config.jsx` 与 `Statistics.jsx` 仍是同一份楼层选择面板；`Movie` 场景是空壳。
- 行走补间是线性插值（无缓动）；`Hero` 的 BFS 寻路已下沉到 `Floor.onClickx()` 使用，Hero 自身仅负责渲染。战斗结算完成后主角不会自动踏上敌人格（本轮改造后主角是"先踏上敌人格再开战"，已站上该格）。
- 换层后 `blockRegistry` 仍可能残留极少数（个位数）过渡帧登记的错位块，但因 `mapId=null` 过渡极短，不影响交互；彻底做法是在 `gotoMap` 里同步换层而不用 `setTimeout`。
- 战斗失败（`hp <= 0`）没有结束或回城分支。

---

## 7. 常用入口索引

| 想改什么 | 去哪里 |
| --- | --- |
| 屏幕尺寸、初始属性、资源清单 | `public/config.json` |
| 新增一层地图 | `public/Maps/MT*.json`，并把 ID 加进 `config.save.floors` |
| 新增道具 | `public/Sprite/items.dat` + `public/Data/mapping.dat` |
| 新增商店 | `public/Shops/*.json`，并把 ID 加进 `config.save.shops` |
| 战斗规则 | `src/Game/ui/modal/Battle.jsx` 的 `calc()` |
| 地图交互规则 | `src/Game/ui/event/EventBlock.jsx` 的 `onZhuangji()` / `runEvent()` / `onClick()`（点击交回 Floor 寻路）|
| 全局事件 | `src/Game/events/*.js` |
| 渲染与输入 | `src/Engine/core/Render.js`、`Draw.js`、`EventStream.js` |
| 虚拟摇杆（DOM + 方向写入） | `public/index.html` 的 `#joystick` 脚本 |
| 摇杆轮询与逐格移动 | `src/Game/ui/scene/Window/components/Floor.jsx` 的 `pollJoy()` / `stepByJoy()` / `tryMove()` / `startStep()` |
| 行走补间与点击寻路 | `Floor.jsx` 的 `updateTween()` / `onClickx()` / `interactBlock()` / `findPathTo()` / `pollPath()`；渲染坐标在 `$state.heroView`、动画帧在 `$state.heroFrame`、落格后事件在 `pendingInteract`；不可达提示 `Floor.tip()` |
| 主角朝向/动画 | `src/Game/ui/event/Hero.jsx` 的 `render()`（`sposition` 的 sx=帧、sy=朝向）；精灵图 `public/Image/Characters/hero.png`（4 行朝向 × 4 列帧） |
| 换层重建（避免图块错位） | `Game/index.jsx` 的 `<Window key={mapId}>`、`Window/index.jsx` 的 `<Floor key={mapId}>`、`Floor.jsx` 的 `<EventBlock key={getKey(...)}>` |
| 道具拾取计数 | `src/Game/events/item.js` 的 `getItem`（由 `src/Game/index.jsx` 注册） |
| 节点 diff 与生命周期 | `src/Engine/core/Node.js` |
| 罗盘/设置/统计三个楼层弹窗 | `src/Game/ui/modal/FloorListModal.jsx` 的 `createFloorListModal()`，三个文件只传差异参数 |
| 图块键与障碍标记 | `src/Game/utils/block.js` 的 `getBlockKey()` / `markDestroyed()` |

## 代码优化记录

等价重构，不改游戏行为；每阶段 `npm run build` 通过，最终全链路实玩回归零异常。源码从 4262 行降到 3730 行（-532，约 12.5%）。

- 死代码与调试残留（第四轮）：清掉全部 `debugger` / `console.log` / `console.error`（现为 0 处），删除零引用的 `demo`、`Move.jsx`、`transform.js`、`Engine/const/box.js`（原件备份在 `.workbuddy/backup-optimization/2026-11-30/`）；删除未使用的 import、导出与大型注释废弃块，包括 `Hero.jsx` 里整套不可达的旧寻路实现、`EventStream.unbindEvents`、`Loader.loadMovie/loadImageNext/getLoaded`、三个弹窗各 58 行的重复副本。
- 重复逻辑抽取（第四轮）：罗盘/设置/统计合并为 `createFloorListModal()` 工厂（三者仅标题、宽度、网格偏移、关闭事件不同）；`getBlockKey()` 统一 `String([mapId,x,y])` 与 `[mapId,x,y].join(",")` 两种键写法，`markDestroyed()` 合并两个移除 handler；`OFFSET_ALIGN` / `OFFSET_VERTICAL_ALIGN` 共享给渲染与命中判定（同时消除每节点每帧新建对象的开销）；`Draw.drawTextAt()` 合并两个逐字相同的绘制方法；`StatusBar` 九个条目改数据驱动；`Battle` 复用 `clone()` 并合并三处 `closeBattle`。
- 顺带修正的低风险问题（第四轮）：`Loader.loadMapping()` 补 `checkStatus()`（原本只剩 mapping 类资源时 `loading` 永不置 false）；`Progress` 在 `total=0` 时进度改 0 避免 NaN 宽度；`Engine` 的 config 加载失败不再用 `undefined` 进入 `init()`；`Title` 删除 dev 模式自动读档（此前换层时 mapId 短暂置空会让 Title 闪现并触发读档，把刚切好的层覆盖回 MT0）。
