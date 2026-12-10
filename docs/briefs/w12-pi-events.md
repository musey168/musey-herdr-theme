# W12 待办 + 项目面板支持 pi 会话事件源（并用 pi 真跑通验收）

> 2026-12-10：本文涉及的功能已按用户指令删除（LoopForge / 角色模板 / thinkrail 调研 / LoopX 目标面板），本文件仅作历史档案。

## 背景（已核实）
- 现在「待办」面板的「会话计划」只读 codex 会话里的 `update_plan`；「项目」面板的需求状态也来自 codex 会话。
- Musey 决定：**总管和所有员工统一用 pi**，所以面板必须能读 pi 的会话事件，否则派出去的任务面板上看不见。
- pi 会话日志位置：`~/.pi/agent/sessions/<目录转义>/<时间戳>_<uuid>.jsonl`（一行一个 JSON 事件）。
- pi 的 todo 事件形态：`message.content[]` 里 `type=="toolCall"` 且 `name=="todo"`，
  `arguments.action=="create"|"update"`，`arguments.tasks[]` 每项有 `subject` / `status`
  （status 取值 pending / in_progress / completed），update 时可能带 `id`。
- pi 的计划/子任务也可能出现在别的 toolCall（自己看真实文件核实，别照抄我这段）。

## 你要做的事
1. 在 `mods/todo/` 的事件源读取里**加一个 pi 源**：读 `~/.pi/agent/sessions/**/*.jsonl`，
   解析 todo toolCall，还原成面板里的待办条目（含状态）。
   - codex 的 `update_plan` 源**保留**，两条源并存，按会话归属分区显示（别混成一片，要看得出哪条来自 pi、哪条来自 codex）。
   - 面板上要能看到这条待办来自哪个会话。
2. `mods/projects/` 侧：需求状态回写同理，要能吃 pi 会话里的状态更新事件。
3. **端到端用 pi 真跑通**（硬要求）：
   - 用 pi 派一个真实任务，让它在会话里调 todo 工具建/改待办；
   - 面板里能看到并状态正确回写；
   - 留证：会话地址（`hc ls --table`）、面板截图（`herdr-app shot`）存 `docs/screenshots/`。
4. 改完跑 `./install.sh` 让面板进本机，再跑 `bash tools/acceptance/run-all.sh` 全绿。

## 文件域
- `mods/todo/`、`mods/projects/`（含各自的 `*.test.js`）
- `docs/screenshots/`（新增截图）
- `docs/待办与评审方案.md`（补 pi 事件源说明）

**不许动**：`mods/goals/`、`mods/worktrees/`、`mods/hc-templates/`、`install.sh`、`layouts/`、
`tools/install-community-templates.sh`、`tools/acceptance/check-musey.sh`、`bin/musey`、
`docs/需求台账.md`、`docs/TODO.md`、`docs/需求全量清单.md`（有人在改这些）。

## 坑（已踩过）
- Herdr 禁止跨 mod import（会报 `resolves outside the application directory`）→ projects 里已有薄实现，别直接 import todo 的代码。
- 改完 mod 必须跑 `./install.sh`（Herdr 启动会重解压内建 mod）。
- bash 3.2 + UTF-8 locale 会吃掉中文字面量的一个字节 → 你写的脚本里别放中文字面量。
- `hc send` 消息里别用反引号（zsh 会当命令执行）。
- 用 `hc ls --table` 找自己的会话地址（pi 里读不到 `HC_TERMINAL_ID`）。
- 单测要覆盖：pi jsonl 解析、状态流转、坏文件不炸（跳过而不是整面板挂掉）。

## 汇报
用 `hc send <自己的地址>` 回报，3–6 行结论先行：改了什么、pi 真跑证据（地址 + 截图路径 + 面板实际显示）、单测数、没做的部分和原因。
