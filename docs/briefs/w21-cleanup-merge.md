# W21 清理冗余 + 合并重复 + 补齐缺失

> 2026-12-10：本文涉及的功能已按用户指令删除（LoopForge / 角色模板 / thinkrail 调研 / LoopX 目标面板），本文件仅作历史档案。

## 背景

- 审计报告在 `docs/审计-功能盘点.md`（只读审计，没改任何文件）。总管已逐条拍板，下面是执行口径。
- 审计里有一部分结论**可能过时**（我已发现一处：审计说 `mods/projects/model.js` 导出了 `STATUS`/`PRIORITY`、
  `mods/goals/model.js` 导出了 `CHECK`/`GOAL`/`GATE` 等，实测这些导出**根本不存在**）。
  所以下面每一条「删」的动作，**动手前必须自己实测引用数**，确认 0 引用再删；引用数不为 0 就保留并在汇报里说明。
- 目标：把重复实现合并成一处、砍掉没用的、补上缺的，让「装了就是一套系统」而不是两套。

## 一、删（做之前每条都要自己复核）

1. **删 `tools/dispatch/` 整个目录**（`dispatch.sh` + 7 个 `manifest*.txt`）。
   理由：它调的是 `codex exec --dangerously-bypass-hook-trust`，与台账 J14「只用 Herdr 可见会话，不许后台黑盒」
   冲突；7 个 manifest 指向的 `/tmp/tasks/*.md` 实测全不存在；功能已被 `bin/musey run`（`hc run --bg`，左侧可见、
   会注入父会话地址）完全覆盖。
   连带改文字：**只改 `docs/功能总览.md`**（把 dispatch.sh 的说法删掉）。`README.md`、`docs/需求台账.md`、
   `docs/TODO.md`、`docs/开发条例.md`、`docs/本机约定.md` 不在你文件域，总管那边统一改。
2. **删死导出**：自己 grep 全仓验证 0 引用后，删掉确实没人用的导出。
   候选：`mods/hc-templates/model.js` 里没被用的导出（该文件不在你文件域，**跳过**）；
   `mods/projects/model.js` 与 `mods/goals/model.js` 里 0 引用的导出。
   实测提示：`STATUSES`、`STATUS_LABEL`、`MARK`、`CYCLE`、`PRIORITIES`、`PRIORITY_LABEL`、`COLORS`、
   `GOAL_STATUSES`、`CHECK_STATUSES`、`GATE_KINDS`、`GATE_STATUSES`、`DECISION_SCOPES`、`DECISION_KINDS`、
   `EVIDENCE_KINDS`、`EVIDENCE_TARGETS` 这些**多半在用**，不要动。用 `rg -n '\b名字\b' mods/` 逐个确认。
3. **删 `tools/panel-icons/changes.svg`**，并从 `tools/patch_panel_icons.py` 里去掉「变更」按钮那条分支
   （「变更」按钮已被 `tools/patch_panel_buttons.py` 删掉，换的图标没人看得见）。
4. **删 13 个一句话提示词模板**（`prompts/` 27 个 → 14 个）。
   判定规则：正文只有 1 行的删，正文 ≥2 行的留。当前实测 1 行的有：
   `ai-god-mode` `audit-agent-text` `break-limits` `deep-research-web` `enforce-and-prune`
   `first-principles-100x` `orchestrate-worktrees` `repo-health-check` `repo-hygiene-legacy`
   `scorecard-and-delete` `take-over-session` `way-faster` `worktree-baseline-lint`。
   自己复核一遍再删，名单写进汇报。删完检查 `install.sh` / `tools/acceptance/check-templates.sh`
   （或类似脚本）里有没有写死的模板数量断言，有就改成 14。
5. **清 `~/.config/herdr-app/shared.json` 的死键**：`cockpit.*`、`wt-tree.screen`、`wt-tree.panel`、
   `review.subject`、`agenttrail.*`。做法：在 `install.sh` 里加一步 python 清理（幂等：键不存在也不报错）。
   `shared.json` 是运行态文件，不要直接改它当交付。

## 二、合并（4 处）

### A. 四个改官方 sheet-tabs 的补丁脚本合成一个

现在这四个都改同一个官方文件 `~/.config/herdr-app/mods/sheet-tabs/main.js`，各自正则替换、各自备份，
锚点错一个就装一半（N15 已踩过这个坑）：

- `tools/patch_tabs.py`
- `mods/todo/patch_tabs.py`（在 `mods/todo/` 下，不是你文件域，**只读它**）
- `tools/patch_panel_buttons.py`
- `tools/patch_panel_icons.py`

合成 `tools/patch_sheet_tabs.py`：一次读文件 → 顺序做四件事（顶栏按钮 → 面板图标 → 模板按钮 → 文件按钮）
→ 一次写回 → 一次 `herdr-app check` → 打印改了什么。
要求：

- **幂等**：连跑两次，第二次必须零改动（自己 `diff` 证明，把 diff 结论写进汇报）。
- **锚点稳**：不许依赖「变更」按钮（会被另一个补丁删掉）。用「文件」按钮或更前面的稳定文本。
- 备份策略沿用现有 `.musey.bak`（一次备份，不要生成 4 份）。
- 删掉 `tools/patch_tabs.py`、`tools/patch_panel_buttons.py`、`tools/patch_panel_icons.py`；
  `mods/todo/patch_tabs.py` 你**可以删**（内容已并入新脚本），并在汇报里写明「已删，install.sh 原来第 69 行调用已去掉」。
- `install.sh` 相应改成调用合并后的一个脚本（`install.sh` 你可改，但**只改这几行**）。

### B. 官方 worktree 入口下线（重复入口）

官方 `mods/new-menu/main.js`、`mods/menu/main.js` 里还有「新建 worktree…」「打开 worktree…」两个入口，
走官方 `worktree` mod（写 `~/.herdr/worktrees/`），和自研左栏 `mods/worktrees`（写 `Desktop/<repo>-wt-<branch>`）
落在不同目录，两个入口并存、互相看不见。

**总管裁决：官方入口下线，只保留自研左栏「工作区」。**

- 做法：在补丁脚本里（或新写 `tools/patch_worktree_menu.py`，随合并脚本一起跑）删掉 `new-menu` 与 `menu`
  里那两行 worktree 入口。幂等。
- **不要删官方 `mods/worktree` 目录本身**（app 升级会重解压恢复），只断入口。
- 删完要确认自研面板的「新建」在界面上仍然可达（用 `herdr-app do` 能证明的部分做，不能点的地方如实写「需人工点」）。

### C. projects 与 goals 两套状态标签统一

projects：`todo/in_progress/blocked/review/done` → 待办/进行中/阻塞/待验收/完成
goals：  `todo/doing/blocked/deferred/done` → 待办/进行中/受阻/搁置/已完成

同一件事两套词，人在两个面板之间切会以为看的是两个系统。
做法：**不动数据结构**（会破坏已落盘的 json），只在两个 mod 各自顶部放同一份中文标签词典（不能跨 mod import，
herdr 禁止），取值统一成：

```
todo = 待办
in_progress / doing = 进行中
blocked = 受阻
review = 待验收
deferred = 搁置
done = 已完成
```

两个 mod 各自的 `normalizeStatus` 保持能吃旧值（`doing`/`in_progress` 互相兼容）。

### D. pi 会话日志解析：单一源

`mods/todo/model.js` 和 `mods/projects/model.js` 各有一份 ~120 行的 pi 会话日志解析
（`piDirName` / `piTodosFromLog` / `parsePlan` / `planFromLog` 等），pi 日志格式一变要改两处。

做法：

- 新建仓库目录 `shared/`，放 `shared/agent-log.js`：**只放纯函数**（解析、正则、状态归一化），不许有任何 UI 依赖。
- `install.sh` 装 mod 时把它复制成 `mods/todo/agent-log.js` 和 `mods/projects/agent-log.js`。
- `mods/projects/model.js` 改成从 `./agent-log.js` 引（这部分在你文件域）。
- `mods/todo/model.js` **不在你文件域**，你不要动它；它现在那份先留着，能跑。**在汇报里写清**
  「mods/todo 侧改造留给另一张票，需要 `mods/todo/model.js` 改成引 `./agent-log.js`」。
- 复制要幂等，并且 `mods/*/agent-log.js` 要在 `.gitignore` 或提交说明里标为生成物（不 git add）。

## 三、补齐

1. **做 `mods/projects/icons/panel.svg`**（现在缺，顶栏「项目」按钮只有字没有图标）。
   照 `mods/goals/icons/panel.svg` 的画法与尺寸来，风格一致。
   再在 `tools/acceptance/check-mods.sh` 加一条断言：**顶栏面板按钮引用的图标文件必须存在**。
2. **`tools/acceptance/run-all.sh` 里跑 `node --test`**：现在 121 项行为断言只有人手动跑，CI 不跑。
   加一段循环跑 `mods/*/*.test.js`，失败必须让 `run-all.sh` 退出码非 0。
   再加一条断言：**每个自研 mod 至少有一个 `*.test.js`**。注意 `mods/hc-templates` 现在 0 个测试，
   这条断言会失败——你**先不要**加这条断言，在汇报里写「hc-templates 缺单测，已由我另派」；
   或者加断言但把 hc-templates 显式排除并注明原因（你选一个，在汇报里说明理由）。
3. **官方 worktree 入口下线**：见二 B。
4. **面板派工注入父会话地址**：查 `mods/projects/` 里有没有「起子会话但任务文本原样透传」的地方
   （`mods/worktrees/store.js` 有这个问题，但**不在你文件域**，跳过，你只查 projects）。
   如果有，参照 `bin/musey` 的做法（先读 `bin/musey` 怎么拿父会话地址）在任务末尾拼上
   「【回报】完成后用 hc send <父会话地址> 回报；拿不到地址就先 `hc ls --table` 找挂着你的父会话」。
   如果 projects 没有这类入口，如实说没有，不要造。

## 四、验收（都要有命令输出当证据）

- `bash tools/acceptance/run-all.sh` → 全绿（包含新加的 node --test）。
- `node --test mods/projects/*.test.js mods/goals/*.test.js` → 全过。
- `herdr-app check ~/.config/herdr-app/mods/{projects,goals,worktrees,todo,hc-templates}` → 全部 check passed、无 WARN。
- 合并后的补丁脚本幂等：连跑两次，第二次零改动，diff 结论写进汇报。
- **不要运行 `./install.sh`**（总管在另一条线上跑，避免撞车）。把 install.sh 应该跑的完整命令序列写在汇报里，
  并且自己先在临时副本上验证过这些命令不会报错。

## 五、禁改（别的 worker 正在改）

`mods/todo/**`（除 `mods/todo/patch_tabs.py` 可删）、`mods/worktrees/**`、`mods/hc-templates/**`、
`layouts/**`、`bin/musey`、`i18n/**`、`README.md`、`docs/需求台账.md`、`docs/需求全量清单.md`、
`docs/TODO.md`、`docs/开发条例.md`、`docs/提示词分层.md`、`docs/社区模板.md`、`docs/终端手册.md`。

你可以改：`tools/**`（除 `tools/acceptance/**` 里的别的脚本）、`prompts/**`、`mods/projects/**`、`mods/goals/**`、
`shared/**`（新建）、`install.sh`（只改补丁调用与新增清理那几行）、`docs/功能总览.md`。

## 六、坑

- bash 3.2 + UTF-8 locale 会吃掉脚本文件里每个中文字面量的一个字节 → 你写的脚本里**只放 ASCII 字面量**。
- Herdr 禁止跨 mod import（`resolves outside the application directory`）→ 共享代码要靠 install.sh 复制分发。
- 改 mod 文件要跑 `./install.sh` 才进本机（这次别跑，交给总管）。
- 布局/官方 mod 被 app 升级会重解压覆盖 → 补丁脚本必须幂等。
- `hc send` 消息里别用反引号（zsh 会当命令执行）。
- 用 `hc ls --table` 找自己的会话地址（pi 里读不到 `HC_TERMINAL_ID`）。
- 不要 `git add` / `git commit` / `git push`。

## 七、汇报

用 `hc send <自己的地址>` 回报，结论先行，逐条对应「一删/二合/三补」，每条写：
动了哪些文件、实测证据（命令+输出摘要）、没做的和原因。不要写空话。
