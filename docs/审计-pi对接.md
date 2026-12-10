# 审计：pi 对接与可用性实测

> **本报告基于删除前的版本；2026-12-10 已删除 LoopForge / 角色模板 / thinkrail 调研 / LoopX，相关结论作废。**
> 正文保留原样（历史档案）。矩阵里涉及项目面板、角色模板的链路行已失效；仍然有效的硬伤是
> 「待办面板串台」与「worktree 面板内派工没跑通」。
> 矩阵第 4 行「目标面板」同样已失效 —— LoopX 于 2026-12-10 按用户指令删除，该面板及其结论作废。

- 审计会话：t9d（`w18-pi-integration`，pi / trae-cn/deepseek-v4.1-flash-max）
- 实测时间：2026-12-09 21:40–22:15
- 截图目录：`docs/screenshots/pi-audit/`
- 测试会话统一前缀 `pi-audit`，全部保留未删：t9f（evidence-slice）、t9h（aw-planner）、t9j（deep-research）
- 方法：每条链路真跑会话或真点面板，取 `hc ls --table` 地址 + 会话日志 + 截图三样证据；只读，未改任何 `mods/**`、`bin/**`、`tools/**`、`install.sh`、`layouts/**`、`i18n/**`

## 覆盖矩阵

| # | 链路 | 结论 | 关键证据 |
| --- | --- | --- | --- |
| 1 | 派工链路（musey run → pi → 左侧可见 → trae-cn → 回报父会话） | **通** | 见 §1 |
| 2 | 待办面板（pi todo → 会话计划段 / 状态 / 来源标签 / 回灌） | **半通**（回灌未实测） | 见 §2 |
| 3 | 项目面板（pi 推进需求状态 → 面板回写） | **不通** | 见 §3 |
| 4 | 目标面板（目标 / 条款 / 证据与 pi 联动） | **没有联动**（该面板 2026-12-10 已删除，结论作废） | 见 §4 |
| 5 | worktree 面板（面板内派工起 pi / 列表刷新） | **存疑（未跑通）** | 见 §5 |
| 6 | 模板面板（手动运行角色 → 起 pi，抽 3 个） | **通**（面板按钮本身未点到） | 见 §6 |
| 7 | 命令面板 / palette（搜「待办」「工作区」并打开） | **通** | 见 §7 |
| 8 | 数据隔离（多 pi 会话并存时面板归属） | **不通（串台）** | 见 §8 |

## §1 派工链路 —— 通

```
$ musey run evidence-slice --name pi-audit-dispatch "…"
started t9f
role:     evidence-slice
session:  pi-audit-dispatch
cwd:      /Users/csb/Desktop/musey-herdr-theme
parent:   t9d
```

- 起的是 pi 会话：`hc get t9f --json` → `argv: ["sh","-c","pi --model trae-cn/deepseek-v4.1-flash-max"]`，`status.app = "pi"`，`template = "evidence-slice"`，`labels = {musey:1, project:/Users/csb/Desktop/musey-herdr-theme, tpl:evidence-slice}`
- 模型是 trae-cn：会话日志首行 `{"type":"model_change","provider":"magpie","modelId":"trae-cn/deepseek-v4.1-flash-max"}`，状态栏也印 `trae-cn/deepseek-v4.1-flash-max • high`
- 左侧「智能体」可见：`hc ls --table` 里 t9f 缩进挂在 t9d 下（`● └─ t9f  pi-audit-dispatch  pi  evidence-slice`）；`herdr-app ls` 把它算作 t9d 的 sub_agents。它默认没有自己的 pane，要看画面得 `herdr-app do terminal.keep --terminal t9f --place tab`（本次这么做的，截图 02 起）
- 回报父会话：任务书末尾自动拼的【回报】段落生效，实收到 `<hc from="t9f pi-audit-dispatch">链路一收到</hc>`
- 截图：`01-dispatch-subagent.png`（左侧列表有 t9f）、`02-todo-panel-pi-session.png`

## §2 待办面板 —— 半通

实测：在 t9f 里让 pi 用 todo 工具建两条待办，再改第二条为 completed。

- 面板「会话计划」段显示正常，来源标签写着 **pi 会话**（截图 02 右上角）
- 状态回写正常：第一条 `◐`（进行中）、第二条 `✓ 已完成`（截图 03，标题栏 `会话 1/2` 也跟着变）
- 未实测：面板里手勾一条 → `nudgeMessage()` 走 `hc send` 回灌 agent。原因是时间不够，且回灌需要 pi 在空闲态接输入；不写「通」也不写「不通」
- 顺带记录：面板对 pi 的会话匹配是「任务文本匹配日志开头，匹配不到就退到该目录**最新**日志」（`mods/todo/store.js` `piSessionFor`），这条退路在 §8 变成串台

截图：`02-todo-panel-pi-session.png`、`03-todo-panel-status-synced.png`

## §3 项目面板 —— 不通（**2026-12-10 面板已删除，本节仅留历史**）

实测：手写一个项目文件 `~/.config/herdr-app/data/projects/p-audit.json`，给需求 `r-audit1` 挂上 `dispatch`（address=t9f，log 指向 t9f 的 pi 会话日志，at 早于该日志里的 todo 记录），然后让面板轮询。

- 面板读到了派工标记：需求行显示「已派工 · pi-audit-dispatch」（截图 08 中间行）
- **需求状态没动**：等了 5 分钟以上，文件里 `status` 仍是 `todo`，`dispatch.received` 仍是 `false`
- 同一份数据单独跑是能算出结果的（`syncStatus('todo', plan, since)` → `in_progress`），所以不是判断逻辑的问题，是面板那条轮询没落到写盘：`poll()` 第一行就 `if (this.busy || !this.open) return`，只有把项目**点开进详情页**才轮询；而且它和 `mutate()` 抢 `busy`。本次点开详情页后仍未写回
- 反面对照：手动改 JSON 的标题，面板 6 秒内自动刷新显示（`watchFolder` 正常）。所以「人改文件 → 面板」通，「pi 会话 → 面板」不通
- 影响面：项目面板的「状态自动流转」对 pi 会话等于不存在，只能人工点状态
- 建议修法：把 `poll()` 的轮询从「详情页」提到面板级（和 `watch()` 一起跑），并对 `readAgentLog` 的 `since` 比较改用毫秒时间戳，别用字符串比（`"2026-12-09T13:45:28.089Z"` 与 `"2026-12-09T13:42:00.000Z"` 字符串比恰好对，但格式一变就错）

截图：`08-projects-status-writeback.png`

## §4 目标面板 —— 没有联动（**2026-12-10 已删除，此节结论作废**）

- 代码级：`mods/goals/{main,store,model}.js` 里没有任何 `hc` / `pi` / `session` 引用，目标面板只读写自己的 `~/.config/herdr-app/data/musey-goals/goals.json`
- 实测：面板打开后只有空态「还没有目标」，与 pi 会话里的 todo 完全无关（截图 11）
- 判断：**这不算 pi 对接缺口，不建议补**。目标面板是人工账本（目标 → 可验证结果 → 证据），让 pi 的 todo 直接改目标状态会把「验收」这一步自动化掉，和 LoopX 设计里「人工闸门」冲突；真正的缺口在 §3（需求级状态回写）。**2026-12-10 更新：LoopX 按用户指令删除，该面板已不存在，本节结论随之作废**

截图：`11-goals-panel.png`

## §5 worktree 面板 —— 存疑（未跑通）

实测命令（等价于点面板里的「派工」）：

```
herdr-app do tab.new --mod worktrees --props '{"action":"dispatch","path":"/Users/csb/Desktop/musey-herdr-theme","template":"evidence-slice","task":"…"}' --focus false
```

- tab 起来了（`tbd7ae14…`），但**没有起 agent 会话**：`hc ls --json` 里没有带 `musey.wt` 标签的新终端，`~/.config/herdr-app/data/worktrees/state.json` 的 `done` 里也没记这次的签名，`error` 为空
- 说明 `actFromProps` 的 dispatch 分支没走到（要么 props 里 `path` 没匹配上 `items`，要么面板在无 pane 的 tab 里没拿到 props）
- 面板内点「派工」按钮本身没点到（多次点坐标无效，见 §6 同样问题），所以这条**不能记通**
- 顺带核实：`startWorker()` 用的是 `hc run --bg --name … <template> <task>`，模板解析和 §1/§6 同一条路，模板确实是 pi；也就是说**代码路径是对的，只是这条 UI 入口没被实测跑通**
- 建议：先用 `hc run --bg --label musey.wt=<path>` 手工确认能起会话，再查 `actFromProps` 里 `p.path` 与 `this.items[].path` 的比较（`samePath`）为什么没命中

## §6 模板面板 —— 通

面板「手动运行」按钮走了 6 次坐标点击都没打开对话框（Herdr 窗口 1710×977 逻辑点，截图按 2 倍缩放，换算后点在了编辑器 tab 上）。改用面板等价路径 `hc run --bg --name … <template> "<task>"` 实测角色：

| 角色 | 地址 | agent | 模型 |
| --- | --- | --- | --- |
| aw-planner | t9h | pi | trae-cn/deepseek-v4.1-flash-max |
| deep-research | t9j | pi | trae-cn/deepseek-v4.1-flash-max |
| evidence-slice | t9f | pi | trae-cn/deepseek-v4.1-flash-max |

- 三个不同类型的角色都起来了、都进了左侧「智能体」、都跑出了回复
- 11 个角色模板的 `command` 字段实测全部一致（`hc templates` → 11 条全是 `pi --model trae-cn/deepseek-v4.1-flash-max`），所以其余 8 个不再逐个起，理由是同一条 `command`、同一个 `hc run` 路径（**2026-12-10 角色模板整套下线，此条仅留历史**）
- 面板代码路径（`mods/hc-templates/store.js` `start()`）就是 `hc run --bg --keep --json --label herdr.space=… <name> <task>`，和上面实测同一条；差别只在 `--keep` 和多两个 label，不影响 agent 选择
- 缺口记录：面板「运行」按钮在本次环境下点不到（可能是我这边坐标换算问题，不是面板 bug），建议人工复核一次

## §7 命令面板 / palette —— 通

- `herdr-app do app.palette` 打开，输入「工作区」→ 出 `工作区  Mod`，回车打开 overlay（`herdr-app status` → `overlays: ["worktrees"]`），截图 06
- 输入「待办」→ 出 `待办  Mod`，回车打开（`overlays: ["todo"]`），截图 07
- 中文输入正常；`mod.json` 里的 `palette` 声明和 `words` 关键词都在生效
- 注意：`herdr-app do mod.open --name todo` 也能直接开，和 palette 等价

截图：`04-palette-open.png`、`05-palette-search-worktree.png`、`06-palette-worktree-open.png`、`07-palette-todo-open.png`

## §8 数据隔离 —— 不通（串台）

现象（截图 09）：焦点在 **t9f**（pi-audit-dispatch）时，待办面板「会话计划」显示的却是 **t9d**（我自己这个审计会话）的待办清单。

复现步骤：

1. 同一目录下有两个 pi 会话：t9d（argv 里带任务文本）、t9f（`musey run` 起的，argv 只有 `pi --model …`）
2. 焦点切到 t9f，看「待办」面板
3. 面板列出的是 t9d 的待办，来源标签仍写「pi 会话」

根因（已核实到具体代码）：

- `mods/todo/store.js` `terminalInfo()` 取任务的规则是「argv 里从 `pi` 之后、不以 `-` 开头、长度 ≥ 12 的参数」。`musey run` 起的会话 foreground.argv 实测是 `["pi","","",""]`——任务是通过 `hc run` 的 task 参数喂进去的，不在 argv 里，于是 `task = ""`
- `piSessionFor(cwd, task)` 在 `task` 为空时**直接退到「该目录最新日志」**（`logs[0]?.path`）。最新日志恰好是另一个会话的，于是认错人
- 对照组：焦点切到 t94（argv 里带完整任务文本）时面板显示的是 t94 自己的三条待办，正确（截图 10）
- 影响面：只要同目录有 ≥2 个 pi 会话，且其中一个是 `musey run` 起的，待办面板就可能显示别人的计划；§3 的项目面板 `piLog(cwd)` 用的是「该目录最新日志」，同一个病
- 建议修法（不改代码，仅建议）：
  1. `terminalInfo()` 补一条来源：`hc get --json` 的 `first_message` / `task` 字段（`hc run` 会记），或者读 `~/.pi/agent/sessions/<dir>/` 里 `session_info` 的 `cwd` + 进程启动时间，用 **pid 启动时刻之后的第一个日志**兜底
  2. 实在匹配不到就**不显示**（面板已有这个设计：「面板不猜」），把兜底从「最新日志」改成「不显示」

截图：`09-todo-crosstalk-t9f-shows-t9d-plan.png`（错）、`10-todo-correct-t94.png`（对）

## 汇总：要修的三件事（**2026-12-10 已按本轮删除指令修订**）

1. **§8 串台**（影响待办面板）——`piSessionFor` / `piLog` 的「最新日志」兜底改成「认不出就不显示」
   （原写「影响待办 + 项目两个面板」；项目面板 2026-12-10 已删）
2. ~~**§3 项目面板状态不回写**——`poll()` 从详情页提到面板级~~
   **（2026-12-10 作废：`mods/projects/` 随 LoopForge 一起删除，这一条不再是待办）**
3. **§5 worktree 面板内派工**——先人工复跑一次，确认是 props 匹配问题还是面板没挂载

不修：§4 目标面板与 pi 无联动（设计如此）—— 该面板 2026-12-10 已删除。

> 2026-12-10 用户指令「待办清空，里面现有的待办不用做了」，上述第 1、3 条随之不再排期；
> 任务书 `docs/briefs/w23-pi-panel-fixes.md` 留作历史档案。
