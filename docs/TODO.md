# TODO

> 本文件是项目账的待办清单，Herdr「待办」面板的「项目账」数据源直接读本文件与 `docs/需求台账.md`。
> **改这里 = 改面板。** 状态看 `docs/需求台账.md`；你提过的每一条（含已扔掉的）看 `docs/需求全量清单.md`。
>
> **2026-12-10：原有待办按用户指令不再需要，已清空。** 下面只剩已完成的历史记录，
> 本文件不再产出任何待办项；面板的「项目账」一栏现在是空的。
>
> **2026-12-10 补注**：同日 LoopX（目标面板，`mods/goals/`）按用户指令删除，
> 下面提到它的历史条目已标注「已删除」。

## 已完成（2026-12-09 一轮的交付）

- [x] W4 自研 worktree 面板（t85 / `mods/worktrees/`）：列出全部 worktree、分支名、ahead-behind、未提交数；新建 worktree 并在 Herdr 建 space；点开走主窗口 tab 不浮窗；删除先存 `wip-*`；面板内派角色任务；agent 状态点（橙=等你 / 绿=完成 / 红=阻塞 / 灰=空闲）；Needs You 计数；已归档收起；官方真相：官方左栏只显示「已登记成 space 的 worktree」，终端建的看不到，官方 mod 只有新建/打开/删除三个动作 → 官方作废改自研。左栏排序 spaces→agents→worktrees；待办按 2026-12-09 指示留在**右上角顶栏**（`mods/sidebar-todo/` 与 `tools/patch_panel_todo.py` 已删）；官方「新建/打开 worktree…」入口已由 `tools/patch_worktree_menu.py` 下线（台账 E12 / E5 / E6 / E7 / E13）
- [x] W5 待办面板加「项目账」数据源（t86 / `mods/todo/`）：读本文件 + `docs/需求台账.md`，与「会话计划」分开展示；项目账条目只读不回灌（台账 I9 / I10 / L1）
- [x] W6 install.sh 两个 bug + 历史残留清理 + 社区模板补齐（t87 / `install.sh`、`tools/install-community-templates.sh`）——**2026-12-10 已删除**（社区模板整套下线，`tools/install-community-templates.sh` 已删）：`mkdir -p "$APP"`（仓库里已有，干净机实测通过）、加 `LC_ALL=C LANG=C`（全文扫过，「变量紧跟中文」处本来就都是 `${VAR}` 写法，无可改项）；历史残留逐项核实后清了上游 mattpocock 插件与 marketplace、`~/.local/share/matt-templates/`、`agent-dashboard-*`（只在废纸篓里，无需动）、`mods/work-items` / `mods/mod-manager` 的孤儿数据目录，备份在 `~/.Trash/musey-cleanup-20261209-195034/`；社区模板本机试用集装 **11 个**（上游共 17：fde-toolkit 5 + jeff-arn 12，装 5+6，剔 6 个项目专用角色），仓库里自研模板 0 个，`prompts/` 27 个，数量口径已统一（台账 I7 / I8 / C10）
- [x] W9 角色派发落地（t8n / `bin/musey`、`mods/hc-templates/`）——**2026-12-10 已删除**：`musey roles` / `musey templates` 与角色模板整套下线，派工只剩 `musey run <任务>`：`musey roles` 列角色名+描述+command，`musey run <角色> <任务>` 派发并回显会话地址；面板降级为「模板作者工具」——保留目录/搜索/新建/编辑/还原/复制/删除/手动运行（次级、不抢焦点），去掉角色推荐与主按钮位，加顶部说明行，条目显示 description（台账 J13 / L5 / N5）

- [x] W11 员工运行时切 pi + 供应商切 trae-cn（t8w / `tools/install-community-templates.sh`、`tools/acceptance/check-musey.sh`）——**2026-12-10 部分已删除**（社区模板下线，pi + trae-cn 这条保留，`musey run` 现在的默认模型就是 `trae-cn/deepseek-v4.1-flash-max`）：11 个角色模板 `command` 从 `codex --no-daemon` 改为 `pi --model trae-cn/deepseek-v4.1-flash-max`；验收断言加「运行时=pi / 含 trae-cn / 禁 minimax-code、minimax-cn、codearts、auto/、group/」；pi 真跑 ≥2 个角色留证（t8x evidence-slice 已完成、t8y deep-research 跑到判官阶段，截图 `docs/screenshots/w11-pi-runtime-agents.png`）；验收 `run-all.sh` 全绿，musey 11 项断言（含「模板不得再出现 `hc send $HC_TERMINAL_ID`」）；**并实测出子会话 `hc send $HC_TERMINAL_ID` 打给自己**，已并入 W15 修（台账 L14 / L15 / L18）
- [x] W12 待办 + 项目面板支持 pi 会话事件源（t8z / `mods/todo/`、`mods/projects/`）——**2026-12-10 已删除**（`mods/projects/` 随 LoopForge 一起下线，待办那一半保留）：读 `~/.pi/agent/sessions/**.jsonl` 里的 `todo` toolCall（create/update、tasks[].subject、status），保留 codex `update_plan` 源；用 pi 真实会话端到端验收：派工 → pi 写 todo → 面板状态回写（t94 实跑，面板显示「会话 1/3」+「pi 会话」标签；单测 38 + 34 全过）；顺带给待办 mod 加了 palette 入口，左栏收起时命令面板能搜到「待办」（台账 L16）

- [x] W14 界面汉化收尾（t93 / `i18n/`）：herdr 分区剩 93 条未译（实测 `check-i18n.sh`：已译 465 / 未译 93）；命令关键词、产品名、协议值、快捷键保留原文并写明理由；改完回写本机并截图自查（台账 E2）

- [x] W15 社区角色模板 11 个正文与描述中文化 + 修子会话回报地址（t96 / `~/.config/herdr-core/templates/`、`tools/install-community-templates.sh`、`bin/musey`）——**2026-12-10 已删除**（模板正文下线；「子会话用任务里给的父会话地址回报」这条规则保留在 `bin/musey` 里）：正文全英→中；`description` 写地道中文一句话；`description_en` 保留；模板正文改「用任务里给的父会话地址回报」；`musey run` 把父会话地址拼进任务并在输出里打 `parent:`；断言「模板正文不得再出现 `hc send $HC_TERMINAL_ID`」；pi 真跑 ≥1 个角色（t98 evidence-slice 真的回报到了父会话 t96 而不是自己，截图 `docs/screenshots/w15-role-zh-evidence-slice*.png`）；正文条目数与英文原文一字不差（台账 L18 / C7 / C10）

## 已完成
- [x] W10 三面板热重载告警修复（t8p / `mods/goals/`、`mods/projects/`、`mods/todo/`）——**2026-12-10 已删除**（`mods/projects/`、`mods/goals/` 均随本轮删除，只有待办那一半保留）：根因不是「轮询被重载丢掉」，而是 ① check 期间发起的宿主调用永不 settle 被记 stranded（projects 改 `if (checking()) return;`）② goals 压根没有后台刷新（改用官方 `watchFolder` 盯 `data/musey-goals/`，不用 `cx.timer`）；三条 check 只剩 “check passed”，86 项单测全过；空态可点不白屏（台账 N12）

- [x] 员工运行时与供应商定案：总管和员工统一用 pi，magpie 侧统一走 `trae-cn/*`（pi `defaultModel` = `trae-cn/deepseek-v4.1-flash-max`；禁 `minimax-code` / `minimax-cn` / `codearts` / `auto/` / `group/`）
- [x] 修掉 pi 在 Herdr 终端里秒崩：根因是 pi 自带 undici 要 `zlib.createZstdDecompress`（Node < 22.15 没有），Herdr 终端的 node 是 v22.14.0 → 给 pi 装独立 Node（`~/.local/share/pi-node/current` = node v24.22.3），实测 `env PATH=/usr/local/bin:/usr/bin:/bin pi -p` 正常
- [x] Otty 彻底卸载（含 hook / skill / 配置 / 偏好）
- [x] ponytail 开到 ultra 档，插件与 3 个 hook 重新启用
- [x] `herdr-app --skill` + `hc --skill` 导成 codex skill（`~/.codex/skills/herdr-core`）
- [x] 角色模板 33 个自研重写，描述汉化，装到 `~/.config/herdr-core/templates`（当时的 33 个自研模板已按 C7 全部退出模板层，后为 11 个社区试用模板）——**2026-12-10 已删除**（角色模板整套下线，模板层只留提示词模板）
- [x] `~/.config/herdr-app/AGENTS.local.md` 常驻约定
- [x] 界面汉化：只保留 herdr 分区（已译 465 条），cockpit 分区随 cockpit 删除
- [x] GitHub 仓库 `musey168/musey-herdr-theme`（公开，MIT © 2026 Musey）
- [x] 唯一主题布局 `layouts/musey-herdr-theme.json` + 一键 `install.sh`
- [x] 删掉废弃的 main-edited 布局、三个报错远程空间
- [x] 路线收敛到纯自研：cockpit 与全部社区生态 mod 卸载，自研 wt-tree / work-items / mod-manager / queue 删除，模板面板保留
- [x] 终端优先入口 `bin/musey`（doctor / new / run / ls / watch / wait / send / stop / rm / results；`roles` / `templates` 于 2026-12-10 删除）
- [x] W17 功能盘点（t9c / `docs/审计-功能盘点.md`，386 行只读审计）：冗余 5 条 / 重复 4 处 / 缺失 5 项 / 做了一半 12 项，证据是 `文件:行号` + 实拍；查出 README 与两本账本互相打架（面板项目账因此显示 7 条假「进行中」）
- [x] W21 清理 + 合并 + 补齐（t9g / `tools/`、`prompts/`、`mods/projects/`、`mods/goals/`、`shared/`、`install.sh`）——**2026-12-10 部分已删除**（`mods/projects/`、`mods/goals/`、`shared/`、`tools/sync-shared.sh` 随本轮删除；`prompts/` 27 → 14 的结论保留）：删 `tools/dispatch/`（走废弃 codex 运行时，被 `musey run` 覆盖）、删 13 个一句话提示词模板（27 → 14）、四个改官方 `sheet-tabs` 的补丁脚本合成 `tools/patch_sheet_tabs.py`（幂等）、官方 worktree 入口下线（`tools/patch_worktree_menu.py`）、新增 `shared/agent-log.js` + `tools/sync-shared.sh`、清 `shared.json` 15 个死键、补 `mods/projects/icons/panel.svg`（顶栏「项目」按钮原来没图标）、`run-all.sh` 接入 `node --test`（当时 123 项全过，现 78 项）
- [x] 删掉批量派工器 `tools/dispatch/dispatch.sh`（2026-12-09 清理：走废弃 codex 运行时，7 个 manifest 任务书全丢，与台账 J14「只用可见会话」冲突，功能已被 `musey run` 覆盖）
- [x] 提示词分层方案落地：14 留 skill、模板层改用社区模板、原「19 转模板」作废
- [x] 仓库 CI：`.github/workflows/acceptance.yml` 已接 push / PR 触发；**2026-12-09 22:33 首次实跑绿灯**（前三次红：全新克隆缺生成物、CI 机器没装社区模板、CI 机器没有 pi，三处都已修，run 48325240155）
- [x] 右侧待办块：读 Codex 会话里的 `update_plan`，做成可勾选清单（端到端验收通过，22 项单测全过）
- [x] 顶栏面板按钮换代（J10）：官方「变更」下线，换成「文件 / 项目 / 目标 / 待办 / 模板」——**2026-12-10 已更新**（项目、目标两个面板先后下线，现为「文件 / 待办 / 模板」）
- [x] 右侧评审块 —— **已砍**，不做（台账 J8）
- [x] 会话历史与记忆库核实：340 个会话 jsonl + Hindsight 9 页 / 111 篇对话文档都在（台账 I12）
- [x] W8 LoopX 全部核心功能做实（t8b / `mods/goals/`）——**2026-12-10 已删除**（`mods/goals/` 整个目录随 LoopX 一起下线，顶栏「目标」按钮一并摘掉）：10 模块全做实，29 项单测全过，已装本机（台账 J15）
- [x] W3 LoopForge 项目与需求管理做全（w3 / `mods/projects/`）——**2026-12-10 已删除**（`mods/projects/` 整个目录下线）：需求能派工、状态自动回写，28 项单测全过，已装本机（台账 J12）
- [x] W7 角色模板入口重定调研（t89）——**2026-12-10 已删除**（方案文档 `docs/角色派发方案.md` 一并移除，台账 J13 结案为已删除）
- [x] Codex skill 完整接入；**Claude Code CLI 作废**（你要求卸载，本机无 `claude`；模板 `command` 现已全部指向 `pi --model trae-cn/deepseek-v4.1-flash-max`，见 W11）（台账 H4）
- [x] 功能总览清单 `docs/功能总览.md`（台账 L9）
- [x] 重启后如何回到工作现场：写进 `docs/本机约定.md`（台账 I11）
- [x] worker 演示数据清理：`projects/p-demo`、`p-other`、`last.json`、`goals.json` 全删（台账 N13）——**2026-12-10 已删除**（这两处数据目录本身已随 LoopForge / LoopX 下线）
- [x] R1–R10 按上下文推定补齐（`docs/需求全量清单.md` 第六节），有出入再说（台账 L 节）
