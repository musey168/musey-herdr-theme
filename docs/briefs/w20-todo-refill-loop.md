# W20 待办「人工改 → 回灌 agent → agent 改写计划 → 面板刷新」整环验证（E15）

> 2026-12-10：本文涉及的功能已按用户指令删除（LoopForge / 角色模板 / thinkrail 调研 / LoopX 目标面板），本文件仅作历史档案。

## 背景（已核实）
- 台账 E15 一直挂着：数据通路已验证（真会话的三步计划能正确渲染），但**人工改完回灌的活体闭环没测过**。
- t8z（W12）交付时明确留了这条：「人改完回灌的活体闭环没测（会打断运行中的会话）」。
- 面板现在的形态（`mods/todo/`）：
  - 「会话计划」段读会话日志里的计划工具调用（codex 的 `update_plan` + pi 的 todo 事件都吃），带来源标签；
  - 底部有「加一条会话计划，回车发送」输入框，可把人工改的条目回灌给当前会话；
  - 「项目账」段是只读的（读 `docs/需求台账.md` / `docs/TODO.md`），**不回灌**。
- 已知缺陷（台账也记着）：agent 处于 blocked 等审批时 `hc send` 会被拒绝 —— 当时行为是通知用户并保留改动，
  这条要**明确产品口径**并写进文档（不许糊过去）。

## 你要做的事
1. **真跑整环**（用 pi 会话，不要用 codex）：
   - 起一个 pi 会话（`hc run --bg --name todo-refill --cwd <仓库> pi --model trae-cn/deepseek-v4.1-flash-max "<让它用 todo 工具建三条计划>"`），
     确认面板「会话计划」段出现这三条、状态对；
   - 在面板里人工改一条（改文字 / 改状态 / 删一条），点「回灌」；
   - 确认：消息真的进了那个会话（`hc read <地址>` 能看到），**agent 真的按回灌改了它的计划**
     （会话日志里的 todo 事件随之变化），面板自动刷新显示新状态。
   - 每一步都要截图，存 `docs/screenshots/todo-refill/`。
2. **把发现的缺陷修掉**（这是重点，别只报不修）：
   - 若人工改在 agent 正忙 / blocked / 会话已退出时回灌失败或静默：给出**明确的产品口径**
     （建议：忙时排队到下一轮、blocked 时提示「等审批」、会话没了就提示「会话已结束，改动未送达」）
     并实现；不许出现「点了没反应也没提示」。
   - 若人工改把 agent 的计划搞乱（例如 agent 那边覆盖了人工的改动）：要能看出来是「人工覆盖 agent」还是
     「agent 覆盖人工」，面板上标清楚。
3. **补单测**：回灌请求的构造、失败分支的提示文案、来源标记（pi / codex）至少各一条。
4. **口径写进文档**：`docs/待办与评审方案.md` 补一节「人工改 → 回灌 → agent 改写 → 面板刷新」的实际行为说明，
   并把台账 E15 的结论给我（你无权改台账，写进汇报里）。

## 文件域
- `mods/todo/`（含 `model.test.js`）
- `docs/待办与评审方案.md`
- `docs/screenshots/todo-refill/`（新增）

**不许动**：`mods/projects/`、`mods/goals/`、`mods/worktrees/`、`mods/hc-templates/`、`install.sh`、
`layouts/**`、`tools/**`、`bin/musey`、`i18n/**`、`docs/需求台账.md`、`docs/TODO.md`、`docs/需求全量清单.md`、
`docs/功能总览.md`、`README.md`（有人在改）。

## 坑（已踩过）
- Herdr 禁止跨 mod import（`resolves outside the application directory`）→ 项目面板已有薄实现，别直接 import。
- 改完 mod 要跑 `./install.sh` 才进本机。
- bash 3.2 + UTF-8 locale 会吃掉中文字面量的一个字节 → 脚本里别放中文字面量。
- `hc send` 消息里别用反引号（zsh 会当命令执行）。
- 用 `hc ls --table` 找自己的会话地址（pi 里读不到 `HC_TERMINAL_ID`）。
- gpui 样式方法**要带括号**：`.truncate()` 而不是 `.truncate`。
- 面板的人工编辑会真的打断正在跑的会话 —— 测试前先想清楚怎么恢复。

## 汇报
用 `hc send <自己的地址>` 回报，结论先行 6–10 行：整环跑通没有、每一步的证据（会话地址 + 截图）、
修了哪几个缺陷、口径是什么、单测数、没做的部分。
