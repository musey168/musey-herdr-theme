# W16 布局逐元素对齐 + 真实点击验证

> 2026-12-10：本文涉及的功能已按用户指令删除（LoopForge / 角色模板 / thinkrail 调研 / LoopX 目标面板），本文件仅作历史档案。

## 背景（已核实）
- 主题布局：`layouts/musey-herdr-theme.json`（唯一主题），已安装到 `~/.config/herdr-app/layouts/musey-herdr-theme.json`。
- 左侧栏现在的顺序：**spaces → agents → worktrees → sidebar-todo**（worktrees 与 sidebar-todo 由
  `tools/patch_layout_worktrees.py` 打进已安装布局；仓库 layouts/ 里没有这两块）。
- 顶栏面板按钮：文件 / 项目 / 目标 / 模板（自研三块 + 官方文件；「变更」已被替换，「待办」按钮已移到左栏）。
- 开发条例硬规矩：元素间距、字号、圆角、hover 态要统一；改完必须 `herdr-app shot` 自己看截图。
- 台账 E3 / E4 就挂着这两条，一直没做。

## 你要做的事
1. **逐元素对齐**：把左栏四块、顶栏按钮、右侧面板区从头到尾走一遍，找出并修掉：
   - 同一区域里块的间距不一致、字号跳档、圆角不统一、hover 反馈强弱不一；
   - 分隔线/标题样式在四块之间不一致；
   - 文字被截断、留白过大、过密拥挤；
   - 空态文案风格不统一。
   原则：**只调视觉，不动功能**；每个改动都要说清为什么、原来什么样、改成什么样。
2. **真实点击验证清单**（能脚本化的用 `herdr-app do ...` 走，其余如实标注「需人工点」）：
   - 左栏「待办」入口 → 右侧待办面板打开（`layout.select{stack:panel-body,child:todo}` + `layout.show{panel}`）；
   - 左栏「工作区」条目 → 主窗口 tab 切换（`space.select`，不浮窗）；
   - 顶栏 文件 / 项目 / 目标 / 模板 四个按钮各自的面板能打开且内容正常；
   - 命令面板能搜到「待办」「工作区」（palette 入口）；
   - 面板关闭/重开、reload 之后不崩、不白屏。
   每条给出：`herdr-app do` 命令 + 截图证据。**GPUI 面板的鼠标点击脚本化不了**，
   这类要如实写「需人工点」，不许假装点过。
3. **截图自查**：每个改动前后各截一张，存 `docs/screenshots/layout/`（`01-左栏-对齐前.png`、
   `02-左栏-对齐后.png` …）。改完自己看一遍，对不齐就再改。

## 文件域
- `layouts/musey-herdr-theme.json`（主题布局；注意：**已安装布局**里的 worktrees/sidebar-todo 两块
  由 `tools/patch_layout_worktrees.py` 管理，别手改已安装文件，改仓库这个）
- `mods/worktrees/`、`mods/sidebar-todo/`、`mods/hc-templates/`（只调样式与间距）
- `docs/screenshots/layout/`（新增）
- `docs/需求台账.md` 里 E3 / E4 两行的状态与说明（只改这两行）

**不许动**：`mods/todo/`、`mods/projects/`、`mods/goals/`、`install.sh`、`tools/**`、`bin/musey`、
`i18n/**`、`README.md`、`docs/需求台账.md`（除 E3/E4 两行）、`docs/TODO.md`、`docs/需求全量清单.md`、
`docs/社区模板.md`、`docs/开发条例.md`、`docs/提示词分层.md`（有人在改）。

## 坑（已踩过）
- **改布局要用 `herdr-app do layout.set` 推送**，不能只改磁盘文件：`app.restart` 会把内存里的旧布局
  写回磁盘，覆盖手工修改。官方 sheet-tabs 的 `tabs` 块不能带 `size`（会闪烁）。
- 改完 mod 要跑 `./install.sh` 才会进本机（脚本里含汉化与面板按钮补丁）。
- bash 3.2 + UTF-8 locale 会吃掉中文字面量的一个字节 → 你写的脚本里别放中文字面量。
- `hc send` 消息里别用反引号（zsh 会当命令执行）。
- 用 `hc ls --table` 找自己的会话地址（pi 里读不到 `HC_TERMINAL_ID`）。
- gpui 样式方法**要带括号**：`.truncate()` 而不是 `.truncate`（写成取值会报 `not a function`）。
- 改完跑 `bash tools/acceptance/run-all.sh` 必须全绿。

## 汇报
用 `hc send <自己的地址>` 回报，结论先行 3–6 行：改了几处（逐条一句话）、对齐前后截图路径、
点击验证清单每条的结果（脚本化的 / 需人工点的分开列）、验收结果、没做的部分和原因。
