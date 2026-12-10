# W22 面板派工回报地址 + hc-templates 单测 + worktree 面板缺口

> 2026-12-10：本文涉及的功能已按用户指令删除（LoopForge / 角色模板 / thinkrail 调研 / LoopX 目标面板），本文件仅作历史档案。

## 背景

- 审计 `docs/审计-功能盘点.md` 3.2：`mods/worktrees/store.js` 的 `startWorker()` 只把任务文本原样透传给
  子会话，**没有注入父会话地址**。11 个社区模板正文全部要求「用任务里给出的父会话地址 `hc send` 回报」
  （W15 已落地这条规则），所以从面板点 ▶ 派出去的 worker 拿不到父地址，只能靠 fallback 猜。
  `bin/musey run` 已经有正确做法（`bin/musey:340-349`），照它抄。
- 审计 3.4：`mods/hc-templates`（1133 行）是五个自研 mod 里唯一**零单测**的。
- 验收口径（`docs/开发条例.md` 第 4 条）：功能必须用 **pi 真跑通**，代码级断言不算验收。

## 一、面板派工注入父会话地址（`mods/worktrees/`）

1. `startWorker()` 在任务文本末尾追加回报说明，格式与 `bin/musey` 一致：
   有父地址 → `【回报】完成后用 hc send <父会话地址> 回报（<地址> 是派你这个会话的父会话）；被卡住也立刻回报，不要静默等待。`
   没有 → `【回报】完成后用 hc ls --table 找到挂着你的父会话，再用 hc send <父会话地址> 回报；被卡住也立刻回报，不要静默等待。`
2. **父会话地址从哪来**：面板不是终端，没有 `HC_TERMINAL_ID`。Herdr 的 mod API 里有
   `terminals()`（等价 `hc ls --json`，每条含 `address` / `parent` / `labels` / `focused` 等）和
   `panes()`（每个 pane 含 `terminal` / `focused` / `tab` / `space`）。
   合理口径：**当前空间里聚焦的那个终端**就是父会话（用户正在跟它聊天）。
   先用 `panes()` 找 `focused === true` 且 `terminal` 非空的 pane，拿它的 terminal 地址；
   拿不到再退一步用 `terminals()` 里最近活跃的那个；
   都拿不到就写 fallback 文案。**不要猜**：拿不到就如实走 fallback。
   面板的状态点（Needs You / 蓝=干活中）本来就是靠轮询终端状态，所以这套查询你在本 mod 里已经有先例，
   照现有写法接上，别自造轮询机制。
3. **真机验证（必须）**：从 worktree 面板真点/真调一次派工，拿到子会话地址，然后：
   - `hc read <子会话地址>` 看得到任务文本里带了回报说明；
   - 子会话**真的** `hc send` 回报到了父会话（把父会话地址和回报正文一起贴进汇报）；
   - 截图存 `docs/screenshots/worktrees/`（命名 `08-派工回报地址.png` 这类）。
   GPUI 面板的鼠标点击脚本化不了；如果只能靠 `herdr-app do` 触发，**如实写「需人工点」**，不许假装点过。

## 二、`mods/hc-templates` 补单测

1. 新建 `mods/hc-templates/model.test.js`，覆盖 `model.js` 里的纯函数：
   `parseTemplate` / `field` / `splitDescription` / `promptText` / `groupOf` / `scopeOf` / `argsOf` /
   `placeholders` / `groupEntries` / `serializeTemplate` / `oneLine` / `modelOf` / `programOf` /
   `nameProblem` / `commandProblem` / `copyName` / `sourceDirOf`。
   目标 **15–25 项**，每项一个断言意图（一个 `test()` 一件事）。
2. 覆盖要点：模板 frontmatter 解析（`name` / `description` / `command` / `scope` / `args` / `group`）、
   描述里带换行时的拆分、命令里模型名的提取、名字重复时报错、命令为空时报错、
   分组时「未分类」归到哪、`serializeTemplate` 往返一致。
3. 跑 `node --test mods/hc-templates/*.test.js` 全绿。
4. 不要改 `mods/hc-templates/main.js` 的行为（另一个 worker 刚做完样式对齐），只加测试文件；
   确实需要改 model.js 时，只做「不改行为的等价重构」，并在汇报里说清。

## 三、自检

- `bash tools/acceptance/run-all.sh` 全绿（含 `node --test` 那段）。
- `herdr-app check ~/.config/herdr-app/mods/hc-templates` → check passed、无 WARN。
- 改了 mod 文件要跑 `./install.sh` 才进本机（跑之前先确认没有别的 worker 在改 `mods/`——
  用 `hc ls --table` 看当前还有谁在动；别人正在改 `mods/worktrees/` 的话，先报给我再动）。

## 文件域

- `mods/worktrees/`（`store.js` 为主）
- `mods/hc-templates/model.test.js`（新建）
- `docs/screenshots/worktrees/`（新增截图）

**不许动**：`mods/todo/`、`mods/projects/`、`mods/goals/`、`layouts/**`、`tools/**`、`install.sh`、
`bin/musey`、`i18n/**`、`README.md`、`docs/需求台账.md`、`docs/TODO.md`、`docs/需求全量清单.md`、
`docs/功能总览.md`、`docs/审计-功能盘点.md`。

## 坑

- Herdr 禁止跨 mod import（`resolves outside the application directory`）。
- 改布局要用 `herdr-app do layout.set` 推送；`app.restart` 会把内存里的旧布局写回磁盘。
- bash 3.2 + UTF-8 locale 会吃掉脚本文件里每个中文字面量的一个字节 → 脚本里只放 ASCII 字面量。
- `hc send` 消息里别用反引号（zsh 会当命令执行）。
- 用 `hc ls --table` 找自己的会话地址（pi 里读不到 `HC_TERMINAL_ID`）。
- 不要 `git add` / `git commit` / `git push`。

## 汇报

用 `hc send <自己的地址>` 回报，结论先行：父会话地址取到了没有、取的是哪个（地址 + 怎么定的）、
真机派工回报的证据（子会话地址、父会话地址、回报原文）、单测几项、没做的和原因。
