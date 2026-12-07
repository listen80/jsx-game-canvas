# 材料摘要

## 材料 1：工作日志 2026-12-07.md（章节「设置面板无敌模式（12:05）」）
来源：D:/remark/jsx-game-canvas/.workbuddy/memory/2026-12-07.md

要点：
- 新增 settings.invincible（config.json 默认 false，Config.jsx 旧档兜底 false），设置面板「操作」区加开关，面板高度 11.6→12.2、录像区/提示/分隔线/返回按钮坐标整体下移 0.72，截图确认无重叠。
- 三条扣血路径全接入：battle.js 导出 isInvincible($state)；settleBattle 无敌时 damage=0 但仍要求能破防（heroHit>0），返回值也用 damage 而非 predict.damage；Battle.jsx 跳过战前附加伤害与回合反击扣血（特性描述照常显示）；common.js startBattle 放宽「血不够打」拦截但保留破防僵局拦截。
- 验证：Temp/cdp/invincible-test.js——开关点击 false→true 并持久化 localStorage.gameSettings；无敌+低血(1)+快速战斗 hp 1→1、kills 0→1、money 0→1；无敌+常规战斗面板 hp 100→100；关闭态 flow-test 战斗 hp 1000→950 正常扣血。零异常。
- 测试坑：CDP 面板坐标是精确设计坐标，screenXY 会额外加 0.5 格中心偏移（适用于格索引），面板开关必须用 panelXY 不加 0.5；实际按钮中心 (854,387)，此前误点 (878,413) 落在返回区。--window-size=1410,758 的实际截图为 1388×604。
- 回归：flow-test 全流程零报错；floors-all2 MT0 首轮触发已知启动竞态（frameErrors=30 DEAD，脚本自动 reload 后 27/28 层全 ok），与本次改动无关。

## 材料 2：invincible-report.txt（自动化验证原始输出）
来源：C:/Users/Administrator/AppData/Local/Temp/cdp/invincible-report.txt

逐行数据：
- [1] 设置开关点击：invincible false -> true (click@854,387) OK
- [2] 持久化：localStorage.gameSettings.invincible=true OK
- [3] 低血快速 MT1：inv=true，hp 1->1，kills 0->1，money 0->1，panel=false，frameErrors=0
- [4] 快速战斗 MT2：inv=true，hp 100->100，kills 1->1，money 1->1，panel=false，frameErrors=0
- [5] 战斗面板 MT3：inv=true，hp 100->100，kills 1->2，money 1->3，panel=true，frameErrors=0
- [6] 关闭后回归 MT1：inv=false，hp 100->100，kills 1->1，money 2->2，panel=false，frameErrors=0
- console exceptions: 0

说明：[6] 受前序状态污染未稳定触发战斗，关闭态扣血结论以 flow-test 全流程 hp 1000→950 为准。

## 材料 3：验证截图
- C:/Users/Administrator/AppData/Local/Temp/cdp/inv-config-on.png —— 设置面板「无敌模式」开关开启状态
- C:/Users/Administrator/AppData/Local/Temp/cdp/inv-battle-panel.png —— 无敌状态下战斗面板

## 材料 4：git 提交信息（来自会话上下文）
- 提交 553f466：feat: 设置面板新增无敌模式——战斗全路径免扣血、低血量可开打
- 改动 6 个文件：public/Bundle/Game.js、public/config.json、src/Game/events/common.js、src/Game/ui/modal/Battle.jsx、src/Game/ui/modal/Config.jsx、src/Game/utils/battle.js
- diff 统计：49 insertions(+), 17 deletions(-)
