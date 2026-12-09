# TODO

> 本文件是项目账的待办清单，Herdr「待办」面板的「项目账」数据源直接读本文件与 `docs/需求台账.md`。
> **改这里 = 改面板。** 状态看 `docs/需求台账.md`；你提过的每一条（含已扔掉的）看 `docs/需求全量清单.md`。

## 进行中（有人在做）

- [x] W4 自研 worktree 面板（t85 / `mods/worktrees/`）：列出全部 worktree、分支名、ahead-behind、未提交数；新建 worktree 并在 Herdr 建 space；点开走主窗口 tab 不浮窗；删除先存 `wip-*`；面板内派角色任务；agent 状态点（橙=等你 / 绿=完成 / 红=阻塞 / 灰=空闲）；Needs You 计数；已归档收起；官方真相：官方左栏只显示「已登记成 space 的 worktree」，终端建的看不到，官方 mod 只有新建/打开/删除三个动作 → 官方作废改自研。左栏排序 spaces→agents→worktrees；待办按 2026-12-09 指示留在**右上角顶栏**（`mods/sidebar-todo/` 与 `tools/patch_panel_todo.py` 已删）；官方「新建/打开 worktree…」入口已由 `tools/patch_worktree_menu.py` 下线（台账 E12 / E5 / E6 / E7 / E13）
- [x] W5 待办面板加「项目账」数据源（t86 / `mods/todo/`）：读本文件 + `docs/需求台账.md`，与「会话计划」分开展示；项目账条目只读不回灌（台账 I9 / I10 / L1）
- [x] W6 install.sh 两个 bug + 历史残留清理 + 社区模板补齐（t87 / `install.sh`、`tools/install-community-templates.sh`）：`mkdir -p "$APP"`（仓库里已有，干净机实测通过）、加 `LC_ALL=C LANG=C`（全文扫过，「变量紧跟中文」处本来就都是 `${VAR}` 写法，无可改项）；历史残留逐项核实后清了上游 mattpocock 插件与 marketplace、`~/.local/share/matt-templates/`、`agent-dashboard-*`（只在废纸篓里，无需动）、`mods/work-items` / `mods/mod-manager` 的孤儿数据目录，备份在 `~/.Trash/musey-cleanup-20261209-195034/`；社区模板本机试用集装 **11 个**（上游共 17：fde-toolkit 5 + jeff-arn 12，装 5+6，剔 6 个项目专用角色），仓库里自研模板 0 个，`prompts/` 27 个，数量口径已统一（台账 I7 / I8 / C10）
- [x] W9 角色派发落地（t8n / `bin/musey`、`mods/hc-templates/`）：`musey roles` 列角色名+描述+command，`musey run <角色> <任务>` 派发并回显会话地址；面板降级为「模板作者工具」——保留目录/搜索/新建/编辑/还原/复制/删除/手动运行（次级、不抢焦点），去掉角色推荐与主按钮位，加顶部说明行，条目显示 description（台账 J13 / L5 / N5）

- [x] W11 员工运行时切 pi + 供应商切 trae-cn（t8w / `tools/install-community-templates.sh`、`tools/acceptance/check-musey.sh`）：11 个角色模板 `command` 从 `codex --no-daemon` 改为 `pi --model trae-cn/deepseek-v4.1-flash-max`；验收断言加「运行时=pi / 含 trae-cn / 禁 minimax-code、minimax-cn、codearts、auto/、group/」；pi 真跑 ≥2 个角色留证（t8x evidence-slice 已完成、t8y deep-research 跑到判官阶段，截图 `docs/screenshots/w11-pi-runtime-agents.png`）；验收 `run-all.sh` 全绿，musey 11 项断言（含「模板不得再出现 `hc send $HC_TERMINAL_ID`」）；**并实测出子会话 `hc send $HC_TERMINAL_ID` 打给自己**，已并入 W15 修（台账 L14 / L15 / L18）
- [x] W12 待办 + 项目面板支持 pi 会话事件源（t8z / `mods/todo/`、`mods/projects/`）：读 `~/.pi/agent/sessions/**.jsonl` 里的 `todo` toolCall（create/update、tasks[].subject、status），保留 codex `update_plan` 源；用 pi 真实会话端到端验收：派工 → pi 写 todo → 面板状态回写（t94 实跑，面板显示「会话 1/3」+「pi 会话」标签；单测 38 + 34 全过）；顺带给待办 mod 加了 palette 入口，左栏收起时命令面板能搜到「待办」（台账 L16）

- [x] W14 界面汉化收尾（t93 / `i18n/`）：herdr 分区剩 93 条未译（实测 `check-i18n.sh`：已译 465 / 未译 93）；命令关键词、产品名、协议值、快捷键保留原文并写明理由；改完回写本机并截图自查（台账 E2）

- [x] W15 社区角色模板 11 个正文与描述中文化 + 修子会话回报地址（t96 / `~/.config/herdr-core/templates/`、`tools/install-community-templates.sh`、`bin/musey`）：正文全英→中；`description` 写地道中文一句话；`description_en` 保留；模板正文改「用任务里给的父会话地址回报」；`musey run` 把父会话地址拼进任务并在输出里打 `parent:`；断言「模板正文不得再出现 `hc send $HC_TERMINAL_ID`」；pi 真跑 ≥1 个角色（t98 evidence-slice 真的回报到了父会话 t96 而不是自己，截图 `docs/screenshots/w15-role-zh-evidence-slice*.png`）；正文条目数与英文原文一字不差（台账 L18 / C7 / C10）

- [ ] W19 README 重写 + 8 张实拍重拍（`README.md`、`docs/screenshots/readme/`）：现版本与现状对不上（写「6 个面板 + 左栏待办入口」）。任务书 `docs/briefs/w19-readme-refresh.md`（台账 F4 / F6）
- [ ] W16 布局逐元素对齐 + 真实点击验证（台账 E3 / E4）：上次派工（t9b）**只做了取证**，仓库代码零改动，对齐前截图在 `docs/screenshots/layout/`。重派任务书 `docs/briefs/w16-layout-align.md`（注意任务书里「左栏四块含 sidebar-todo」已过时，现为三块：空间 / 智能体 / 工作区）
- [ ] W22 面板派工注入父会话地址 + `mods/hc-templates` 补单测（台账 E15 之外）：`mods/worktrees/store.js` 的 `startWorker` 原样透传任务文本，worker 拿不到父地址回报不了；`mods/hc-templates` 1133 行零单测。任务书 `docs/briefs/w22-panel-dispatch-and-tests.md`
- [ ] W20 待办「人工改 → 回灌 agent → agent 改写计划 → 面板刷新」整环验证（台账 E15）：数据通路已验证，**活体闭环从未在真会话上跑过**；要明确忙时 / blocked / 会话已退出的产品口径。任务书 `docs/briefs/w20-todo-refill-loop.md`
- [ ] W23 pi 对接三处硬伤（`docs/审计-pi对接.md` / W18 实测）：① **串台** —— 同目录多会话时待办面板显示别的会话的待办（`piSessionFor` 认不出就退到「最新日志」，`musey run` 起的会话 argv 里没有任务文本）；② **项目面板状态不回写** —— `poll()` 绑在详情页的 `this.open` 上，只有点开项目才轮询；③ **worktree 面板内派工** —— props 走 `actFromProps` 没命中，没起会话。任务书 `docs/briefs/w23-pi-panel-fixes.md`（优先级高于任何新功能）
- [ ] 补跑 8 个社区角色模板（11 个里只真跑过 evidence-slice ×2、deep-research、aw-planner）：按验收口径「必须 pi 真跑通」，其余要补会话地址 + 回复证据

## 待做（还没派工）

- [ ] 上下文用量指示（thinkrail 中优先级项）：显示当前会话上下文占用比例，取不到就显示「不可用」，不装样子（`docs/thinkrail-调研.md` 该抄清单中优先级「中」）（台账 R35）
- [ ] 三台服务器恢复登记：**网络阻塞，非配置问题**（19:50 复测：chantou-* 直连与代理都被掐断，shuning-test 已 connected）；网络一恢复跑 `hc machine add <名> --name <名>` 即可（台账 J11）
- [ ] 左侧栏收口：左侧三块（空间 / 智能体 / 工作区）间距、字号、圆角、hover 统一 + 真实点击验证（台账 E3 / E4）
- [ ] `mods/todo/model.js` 改引共享解析 `./agent-log.js`（源已在 `shared/agent-log.js`，`tools/sync-shared.sh` 负责复制分发；todo 侧还没改）

## 已完成

- [x] W10 三面板热重载告警修复（t8p / `mods/goals/`、`mods/projects/`、`mods/todo/`）：根因不是「轮询被重载丢掉」，而是 ① check 期间发起的宿主调用永不 settle 被记 stranded（projects 改 `if (checking()) return;`）② goals 压根没有后台刷新（改用官方 `watchFolder` 盯 `data/musey-goals/`，不用 `cx.timer`）；三条 check 只剩 “check passed”，86 项单测全过；空态可点不白屏（台账 N12）

- [x] 员工运行时与供应商定案：总管和员工统一用 pi，magpie 侧统一走 `trae-cn/*`（pi `defaultModel` = `trae-cn/deepseek-v4.1-flash-max`；禁 `minimax-code` / `minimax-cn` / `codearts` / `auto/` / `group/`）
- [x] 修掉 pi 在 Herdr 终端里秒崩：根因是 pi 自带 undici 要 `zlib.createZstdDecompress`（Node < 22.15 没有），Herdr 终端的 node 是 v22.14.0 → 给 pi 装独立 Node（`~/.local/share/pi-node/current` = node v24.22.3），实测 `env PATH=/usr/local/bin:/usr/bin:/bin pi -p` 正常
- [x] Otty 彻底卸载（含 hook / skill / 配置 / 偏好）
- [x] ponytail 开到 ultra 档，插件与 3 个 hook 重新启用
- [x] `herdr-app --skill` + `hc --skill` 导成 codex skill（`~/.codex/skills/herdr-core`）
- [x] 角色模板 33 个自研重写，描述汉化，装到 `~/.config/herdr-core/templates`（当时的 33 个自研模板已按 C7 全部退出模板层，现为 11 个社区试用模板）
- [x] `~/.config/herdr-app/AGENTS.local.md` 常驻约定
- [x] 界面汉化：只保留 herdr 分区（已译 465 条），cockpit 分区随 cockpit 删除
- [x] GitHub 仓库 `musey168/musey-herdr-theme`（公开，MIT © 2026 Musey）
- [x] 唯一主题布局 `layouts/musey-herdr-theme.json` + 一键 `install.sh`
- [x] 删掉废弃的 main-edited 布局、三个报错远程空间
- [x] 路线收敛到纯自研：cockpit 与全部社区生态 mod 卸载，自研 wt-tree / work-items / mod-manager / queue 删除，模板面板保留
- [x] 终端优先入口 `bin/musey`（doctor / templates / new / run / ls / watch / wait / send / stop / rm / results）
- [x] W17 功能盘点（t9c / `docs/审计-功能盘点.md`，386 行只读审计）：冗余 5 条 / 重复 4 处 / 缺失 5 项 / 做了一半 12 项，证据是 `文件:行号` + 实拍；查出 README 与两本账本互相打架（面板项目账因此显示 7 条假「进行中」）
- [x] W21 清理 + 合并 + 补齐（t9g / `tools/`、`prompts/`、`mods/projects/`、`mods/goals/`、`shared/`、`install.sh`）：删 `tools/dispatch/`（走废弃 codex 运行时，被 `musey run` 覆盖）、删 13 个一句话提示词模板（27 → 14）、四个改官方 `sheet-tabs` 的补丁脚本合成 `tools/patch_sheet_tabs.py`（幂等）、官方 worktree 入口下线（`tools/patch_worktree_menu.py`）、新增 `shared/agent-log.js` + `tools/sync-shared.sh`、清 `shared.json` 15 个死键、补 `mods/projects/icons/panel.svg`（顶栏「项目」按钮原来没图标）、`run-all.sh` 接入 `node --test`（现 123 项全过）
- [x] 删掉批量派工器 `tools/dispatch/dispatch.sh`（2026-12-09 清理：走废弃 codex 运行时，7 个 manifest 任务书全丢，与台账 J14「只用可见会话」冲突，功能已被 `musey run` 覆盖）
- [x] 提示词分层方案落地：14 留 skill、模板层改用社区模板、原「19 转模板」作废
- [x] 仓库 CI：`.github/workflows/acceptance.yml` 已接 push / PR 触发；**2026-12-09 22:33 首次实跑绿灯**（前三次红：全新克隆缺生成物、CI 机器没装社区模板、CI 机器没有 pi，三处都已修，run 48325240155）
- [x] 右侧待办块：读 Codex 会话里的 `update_plan`，做成可勾选清单（端到端验收通过，22 项单测全过）
- [x] 顶栏面板按钮换代（J10）：官方「变更」下线，换成「文件 / 项目 / 目标 / 待办 / 模板」
- [x] 右侧评审块 —— **已砍**，不做（台账 J8）
- [x] 会话历史与记忆库核实：340 个会话 jsonl + Hindsight 9 页 / 111 篇对话文档都在（台账 I12）
- [x] W8 LoopX 全部核心功能做实（t8b / `mods/goals/`）：10 模块全做实，29 项单测全过，已装本机（台账 J15）
- [x] W3 LoopForge 项目与需求管理做全（w3 / `mods/projects/`）：需求能派工、状态自动回写，28 项单测全过，已装本机（台账 J12）
- [x] W7 角色模板入口重定调研（t89）：方案 `docs/角色派发方案.md`，已定「角色由总管派发，面板降级为作者工具」（台账 J13）
- [x] Codex skill 完整接入；**Claude Code CLI 作废**（你要求卸载，本机无 `claude`；模板 `command` 现已全部指向 `pi --model trae-cn/deepseek-v4.1-flash-max`，见 W11）（台账 H4）
- [x] 功能总览清单 `docs/功能总览.md`（台账 L9）
- [x] 重启后如何回到工作现场：写进 `docs/本机约定.md`（台账 I11）
- [x] worker 演示数据清理：`projects/p-demo`、`p-other`、`last.json`、`goals.json` 全删（台账 N13）
- [x] R1–R10 按上下文推定补齐（`docs/需求全量清单.md` 第六节），有出入再说（台账 L 节）
