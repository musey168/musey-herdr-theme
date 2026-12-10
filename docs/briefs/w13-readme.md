# W13 README 按纯自研路线重写 + 真实界面截图

> 2026-12-10：本文涉及的功能已按用户指令删除（LoopForge / 角色模板 / thinkrail 调研 / LoopX 目标面板），本文件仅作历史档案。

## 背景（已核实，别再自行推翻）
- 本项目是 **Herdr 主题 + 自研面板**：唯一主题布局、左侧栏（空间 / 智能体 / 工作区 / 待办入口）、
  顶栏四个自研面板按钮（文件 / 项目 / 目标 / 模板）、右侧面板区、自研 6 个 mod。
- 官方能力保留不动（Herdr 自带的终端、标签页、空间、会话），**不自造运行时**。
- 社区生态（cockpit / wt-tree / work-items / mod-manager / queue 等）已按用户要求全部删掉，README 里不许再提。
- 现在已经做完并验收的：LoopForge 项目与需求管理、LoopX 目标与验收、待办面板（会话计划 + 项目账）、
  自研 worktree 面板（左侧栏）、角色派发（`musey run <角色> "<任务>"`）、面板热重载修复。

## 你要做的事
1. 重写仓库根 `README.md`：
   - 开头一句话说清这是什么、装完能得到什么；
   - 快速上手：`./install.sh` 一键装（说明它干了什么）、`musey` 命令入口、`hc` 派工入口；
   - 左侧栏 / 顶栏 / 右侧面板各有什么，哪些是官方、哪些是自研（照 `docs/功能总览.md` 的口径，别自创）；
   - 角色派发怎么用（总管在会话里一句话派出去，面板只是模板作者工具）；
   - 目录结构、验收脚本怎么跑（`bash tools/acceptance/run-all.sh`）、开发条例摘要（`docs/开发条例.md`）；
   - 不要写产品规划、不要写没实现的功能、不要留 TODO 占位。
2. 配真实截图：README 里引用的每张图都必须是真的（`herdr-app shot` 现拍），
   存 `docs/screenshots/readme/`，命名用序号（`01-左侧栏.png`、`02-待办面板.png`…）。
   - 截图前按需 `herdr-app do space.select --index N` 切到对应空间、`herdr-app do layout.show --name ...` 开面板，
     拍完切回原状态。
   - 图片分辨率别太大（截图后可用 `sips -Z 1600` 缩放）。
3. 跑一遍验收：`bash tools/acceptance/run-all.sh` 必须全绿。

## 文件域
- `README.md`（重写）
- `docs/screenshots/readme/`（新增）

**不许动**：`mods/**`、`install.sh`、`layouts/**`、`tools/**`、`bin/musey`、`i18n/**`、
`docs/需求台账.md`、`docs/TODO.md`、`docs/需求全量清单.md`、`docs/社区模板.md`、`docs/开发条例.md`、
`docs/待办与评审方案.md`（有人在改）。README 里引用的其它文档只读，不许改。

## 坑（已踩过）
- Herdr 启动会重解压内建 mod；截图前如果改了 mod 记得 `./install.sh`。
- bash 3.2 + UTF-8 locale 会吃掉中文字面量的一个字节 → 你写的脚本里别放中文字面量。
- `hc send` 消息里别用反引号（zsh 会当命令执行）。
- 用 `hc ls --table` 找自己的会话地址（pi 里读不到 `HC_TERMINAL_ID`）。

## 汇报
用 `hc send <自己的地址>` 回报，结论先行 3–6 行：README 覆盖了哪几块、几张截图放在哪、验收结果、没做的部分。
