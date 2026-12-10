# W23 pi 对接三处硬伤（串台 / 项目状态不回写 / worktree 派工）

> 2026-12-10：本文涉及的功能已按用户指令删除（LoopForge / 角色模板 / thinkrail 调研 / LoopX 目标面板），本文件仅作历史档案。

## 背景

`docs/审计-pi对接.md`（W18 / t9d，只读实测，12 张截图在 `docs/screenshots/pi-audit/`）跑完 8 条链路，
查出三处真问题。这是本项目目前**最硬的功能缺口**，优先级高于任何新功能。

## 一、串台：待办 + 项目面板认错会话（最优先）

现象：同目录有 ≥2 个 pi 会话时，待办面板「会话计划」显示的是**别的会话**的待办
（截图 `09-todo-crosstalk-t9f-shows-t9d-plan.png` 错、`10-todo-correct-t94.png` 对）。

已定位的根因（照抄审计结论，改之前自己再核一遍）：

- `mods/todo/store.js` 的 `terminalInfo()` 取任务文本的规则是「argv 里 `pi` 之后、不以 `-` 开头、长度 ≥ 12 的参数」。
  `musey run` 起的会话 `foreground.argv` 实测是 `["pi","","",""]`（任务是通过 `hc run` 的 task 参数喂的，不在 argv 里），
  于是 `task = ""`。
- `piSessionFor(cwd, task)` 在 task 为空时**退到「该目录最新日志」**（`logs[0]?.path`）→ 认错人。
- `mods/projects` 的 `piLog(cwd)` 用的是同一个「该目录最新日志」兜底，同一个病。

修法：

1. `terminalInfo()` 再找一个可靠来源：`hc get <地址> --json` 里有没有 `first_message` / `task` 字段
   （`hc run` 会记），有就用它；没有就往下走。
2. 还是认不出时，**不要显示**（面板的设计原则是「面板不猜」）：把兜底从「最新日志」改成「认不出就不显示」，
   空态写清楚「认不出当前会话的计划」。
3. `mods/projects` 的 `piLog(cwd)` 同样改：认不出这个会话就不做状态回写，不要拿别人的日志算。
4. 不要用「进程启动时刻之后的第一个日志」这种猜法兜底——除非能保证认得准，否则宁可不显示。

验收：同一个目录起两个 pi 会话（一个 `musey run` 起、一个手动起），焦点切换时待办面板显示的必须是**各自**的待办；
认不出时显示空态而不是别人的内容。截图存 `docs/screenshots/pi-audit/12-串台修复.png`。

## 二、项目面板：pi 推进需求，状态不回写

现象（截图 `08-projects-status-writeback.png`）：需求挂了 `dispatch`（指向一个真 pi 会话），等 5 分钟以上，
文件里 `status` 仍是 `todo`、`dispatch.received` 仍是 `false`。**面板读到了派工标记，但轮询没落到写盘。**

已定位的根因：`mods/projects/main.js` 的 `poll()` 第一行 `if (this.busy || !this.open) return`——
只有把项目点开进详情页才轮询；而且它和 `mutate()` 抢 `busy`。
对照组证明「人改文件 → 面板」是通的（`watchFolder` 正常，6 秒内刷新）。
数据层也正常：单独跑 `syncStatus('todo', plan, since)` 能算出 `in_progress`。

修法：

1. 把轮询从「详情页」提到**面板级**（和 `watch()` 一起常驻跑），别绑在 `this.open` 上。
2. `readAgentLog` 的 `since` 比较**改用毫秒时间戳**比较，别用字符串比
   （现在比的是 `"2026-12-09T13:45:28.089Z"` 和 `"2026-12-09T13:42:00.000Z"`，格式一变就错）。
3. 写盘要幂等：只有算出来的状态和当前状态不同才写，避免每次轮询都动盘（面板会一直闪）。

验收：真跑一次 —— 起一个 pi 会话让它用 todo 工具建计划并推进，需求状态在面板上**自己**从待办变成进行中，
有截图 + 有会话地址。截图存 `docs/screenshots/pi-audit/13-项目状态回写.png`。

## 三、worktree 面板内的派工入口

现象：审计用等价命令
`herdr-app do tab.new --mod worktrees --props '{"action":"dispatch","path":"…","template":"evidence-slice","task":"…"}'`
起了 tab，但**没起 agent 会话**（`hc ls --json` 里没有带 `musey.wt` 标签的新终端，
`~/.config/herdr-app/data/worktrees/state.json` 的 `done` 里也没有这次的签名，`error` 为空）。

修法：

1. 先定位：`actFromProps` 的 dispatch 分支里，`p.path` 和 `this.items[].path` 的比较（`samePath`）为什么没命中；
   或者面板在无 pane 的 tab 里根本没拿到 props。把结论写进汇报。
2. 修好之后，**面板派出去的任务文本里要带父会话地址**（W22 那张票的内容）：
   `【回报】完成后用 hc send <父会话地址> 回报；拿不到地址就先 hc ls --table 找挂着你的父会话`。
   父地址从「当前聚焦的终端」取（`panes()` 里 `focused === true` 且 `terminal` 非空的那个）。
3. 真机验证：面板里真的派出一个 pi 会话，拿到地址，`hc read <地址>` 看到任务文本里带了回报说明，
   子会话真的 `hc send` 回报到了父会话。GPUI 面板点不到鼠标就如实写「需人工点」，**不许假装点过**。

## 四、验收底线

- `bash tools/acceptance/run-all.sh` 全绿（含 123 项 `node --test`）。
- 三处修复各有单测（串台认不出时不显示、回写幂等、派工地址拼接）。
- 改了 mod 文件要跑 `./install.sh` 才进本机（跑之前先 `hc ls --table` 看有没有别人在改 `mods/`）。
- 结论、证据（会话地址 + 截图路径）、没做的部分，逐条写进汇报。

## 文件域

- `mods/todo/`（`store.js` 的会话匹配）
- `mods/projects/`（`main.js` 的轮询、`store.js` 的日志定位）
- `mods/worktrees/`（`store.js` 的派工）
- `docs/screenshots/pi-audit/`（新增截图）

**不许动**：`mods/goals/`、`mods/hc-templates/`、`layouts/**`、`tools/**`、`install.sh`、`bin/musey`、
`i18n/**`、`prompts/**`、`README.md`、`docs/需求台账.md`、`docs/TODO.md`、`docs/需求全量清单.md`、
`docs/功能总览.md`、`docs/审计-功能盘点.md`、`docs/审计-pi对接.md`。

## 坑

- Herdr 禁止跨 mod import → 共享代码走 `shared/` + `tools/sync-shared.sh`。
- bash 3.2 + UTF-8 locale 会吃掉脚本里每个中文字面量的一个字节 → 脚本里只放 ASCII 字面量。
- `hc send` 消息里别用反引号；子会话里 `hc send $HC_TERMINAL_ID` 打的是自己，必须用父地址。
- 用 `hc ls --table` 找自己的会话地址（pi 里读不到 `HC_TERMINAL_ID`）。
- gpui 样式方法要带括号：`.truncate()` 不是 `.truncate`。
- 不要 `git add` / `git commit` / `git push`。

## 汇报

用 `hc send <自己的地址>` 回报，结论先行：三处各自修没修、怎么修的、证据（会话地址 + 截图）、
单测数、没做的和原因。
