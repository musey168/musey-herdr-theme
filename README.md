<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/logo-light.svg">
  <img src="docs/assets/logo.svg" alt="musey-herdr-theme" width="420">
</picture>

**把终端里的编码 agent，变成一支分工明确的工程团队。**

角色模板 · 常驻技能 · 批量派工 · 中文工作台

[![CI](https://img.shields.io/github/actions/workflow/status/musey168/musey-herdr-theme/acceptance.yml?branch=main&label=CI)](https://github.com/musey168/musey-herdr-theme/actions/workflows/acceptance.yml)
[![License](https://img.shields.io/badge/license-MIT-2ea44f.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-macOS%20%7C%20Linux-lightgrey.svg)](install.sh)
[![UI](https://img.shields.io/badge/UI-简体中文-1a7f37.svg)](i18n/)
[![Templates](https://img.shields.io/badge/角色模板-社区试用集-blue.svg)](tools/install-community-templates.sh)
[![Skills](https://img.shields.io/badge/常驻技能-14-blue.svg)](skills/)
[![Stars](https://img.shields.io/github/stars/musey168/musey-herdr-theme?style=social)](https://github.com/musey168/musey-herdr-theme/stargazers)

</div>

---

## 这是什么

`musey-herdr-theme` 是一个终端优先的**工作台主题 + 角色模板体系**，
让编码 agent 从「一个什么都会一点的助手」变成「一支有岗位分工的工程团队」。

走的是纯自研路线：界面只保留运行环境和官方自带的能力，
常驻技能、面板 mod、汉化流水线、工具链全部由本仓库提供；角色模板层先用社区模板试用，验证后再由我们自研重写，
不依赖任何第三方生态 mod。

它解决的三个具体问题：

| 痛点 | 现状 | 本项目的做法 |
| --- | --- | --- |
| 每次都要从零描述需求 | 一句 prompt 承载所有意图，agent 自由发挥 | 角色模板带上下文、边界和汇报格式；试用集装社区现成的，逐个验证 |
| 上下文越用越脏 | 判断方法论和一次性任务混在一起，注意力被稀释 | 14 个常驻技能管「怎么判断」，模板管「干什么活」，两层分开 |
| 活派出去就失联 | 起一个 agent 要手打一长串命令，多个任务互不知情 | 批量派工器一次发一整批，文件域隔离，跑完自动汇总 |

适合的场景：一个人（或一个小团队）用终端干活，需要并行推进多个互不重叠的任务，
并且要求每个任务的范围、验收方式和产出形式都是事先说清楚的。

## 快速开始

前置：Herdr app `0.1.21+`、herdr-core `0.1.23+`（命令 `hc`）、Codex CLI `0.175+`。
Python 3 与 Node.js 只在跑汉化流水线和验收脚本时需要。

```bash
git clone https://github.com/musey168/musey-herdr-theme.git
cd musey-herdr-theme
./install.sh
```

`install.sh` 分六步：主题布局 → 面板 mod → 角色模板 → 常驻技能 → 界面汉化 → 本机约定，
最后把 `bin/musey` 链到 `~/.local/bin/musey`。
装完在 Herdr 命令面板里搜 `musey-herdr-theme` 切过去，或直接：

```bash
herdr-app do layout.switch --name musey-herdr-theme
```

mod 支持热重载，一般不用重启 app。`./install.sh` 也是恢复现场的命令：
任何一步被官方 app 升级冲掉，重跑一遍即可回到已知状态。

## 工作台长什么样

主题布局只有一份 `layouts/musey-herdr-theme.json`：左侧栏（空间 + 智能体列表）、
中间主窗格（终端标签页）、右侧面板（文件 / 改动 / 模板三块）。

<img src="docs/screenshots/workspace.png" width="900">

左侧是官方自带的空间与智能体列表：空间下面直接挂出 worktree 和分支名，
点开走主窗口标签页，不弹浮窗。
中间是终端标签页，agent 在这里跑。
右侧最右一块是本仓库的**模板面板**：最外层是「模板」目录，目录下分「角色模板 / 提示词模板」两块；
角色模板能搜索、查看、编辑、直接运行，提示词模板点一下就插进当前对话框。

## 核心能力

**角色模板体系**

- 模板层当前是**社区试用集**：`tools/install-community-templates.sh` 一键装 8 个社区角色
  （fde-toolkit 的 aw-planner / aw-implementer / aw-reviewer，herdr-templates 的 coordinator /
  deep-research / design-impl / evidence-slice / eval-bench），装到 `~/.config/herdr-core/templates`。
- 装的时候只改两处：`command` 换成本机有的 `codex --no-daemon`，并追加 `source` / `license` 字段。
  试用之后由我们自研重写真正好用的那些进仓库。
- 判断方法论那一层留在**常驻技能**里（14 个自研技能），不占父 agent 上下文，做完即止。
- 模板不占父 agent 的上下文，做完即止；需要跟人来回对稿的角色留在技能层，
  因为子 agent 没法追问用户，只能单向汇报。

**常驻技能分层**

- `skills/` 下 14 个常驻技能，全部自研：读一次会改变后续所有动作的判断类方法论。
- 分层依据是上下文成本，不是功能多少 —— 一次性交付归模板，行为风格归插件。

**终端入口**

- `bin/musey` 是终端优先的入口，一条命令覆盖开项目、派任务、看结果、收尾：
  `doctor` / `templates` / `new` / `run` / `ls` / `watch` / `wait` / `send` / `stop` / `rm` / `results`。
- `musey doctor` 自检工具链、模板、技能和残留项；`musey new` 直接在
  `~/Desktop/<repo>-wt-<name>` 建 worktree 和 `feat/<name>` 分支。

**终端派工与并行**

- `tools/dispatch/dispatch.sh` 按 manifest 批量起 agent，每批并发数可控，
  跑完自动输出 `名字 / 任务 / 耗时 / 退出码 / 结果` 汇总。
- 协议要点：默认不开 worktree（需要的是文件域不重叠，不是目录隔离）；
  任务书必须写清目标、文件域、验收命令。
- 实测基线：一轮 47 分钟、3 个 worker、5 次返工。改成批处理 + 文件域并行后，
  同等人力下一批从「47 分钟出 3 个半成品」变成「60 分钟出 6 个自验收成品」，约一个数量级。

**模板面板**

- `mods/hc-templates` 是仓库里唯一的面板 mod：角色模板的列表、搜索、查看、编辑、新建、直接运行，
  装在主题布局右侧。
- 面板和 `hc templates` 读写的是同一个目录（`~/.config/herdr-core/templates`），
  终端里建的模板，界面里立刻能看到。

**界面汉化**

- `i18n/` 现在只保留 herdr 一个分区：`i18n/zh/herdr.json` 是译文表（共 465 条），
  `i18n/files/herdr.json` 记录这个分区负责哪些界面文件，`i18n/zh/herdr.src.json` 是候选文案清单
  （当前抽取到 98 条，其中 89 条还没译文，主要是命令关键词、产品名、协议值和快捷键，保留原文）。
- 流水线完整：抽取 → 过滤 → 翻译 → 回写 → `node --check` 语法校验。
  抽取产物（`i18n/raw.json`、`i18n/clean.json`）不入库，随时可重跑。
- 官方 app 升级会重新解压内置 mod 的 JS，汉化会被冲掉，重跑 `./install.sh` 即可恢复。

**验收与 CI**

- `tools/acceptance/` 下五个验收脚本：仓库形象、角色模板、常驻技能、面板 mod、汉化，
  一次跑完输出 PASS/FAIL 汇总，退出码 0 表示全过。
- CI 工作流在 `.github/workflows/acceptance.yml`，本地用 `ACCEPTANCE_CI=1` 跑同一套脚本。

## 架构

```mermaid
graph TB
  subgraph REPO["仓库 · 本项目"]
    T["角色模板试用集<br/>社区 8 个<br/>+ 自研重写"]
    S["常驻技能 14<br/>skills/*/SKILL.md"]
    L["主题布局<br/>layouts/musey-herdr-theme.json"]
    P["模板面板 mod<br/>mods/hc-templates"]
    B["终端入口<br/>bin/musey"]
    D["批量派工器<br/>tools/dispatch/dispatch.sh"]
    X["汉化流水线<br/>tools/extract.py · clean.py · apply.py"]
    V["验收脚本 ×5<br/>tools/acceptance/"]
  end

  subgraph RUNTIME["运行态"]
    A["Codex CLI agent<br/>hc run 起的后台终端"]
    H["Herdr app 工作台"]
  end

  T --> A
  S --> A
  B --> A
  D --> A
  L --> H
  P --> H
  X --> H
  V --> T & S & P & X
  A --> V
```

安装时的执行链：

```mermaid
sequenceDiagram
  participant U as 你
  participant I as install.sh
  participant A as ~/.config/herdr-app
  participant C as ~/.config/herdr-core
  participant K as ~/.codex/skills
  U->>I: ./install.sh
  I->>A: 1 主题布局（layout.set + layout.switch）
  I->>A: 2 面板 mod
  I->>C: 3 角色模板
  I->>K: 4 常驻技能
  I->>A: 5 界面汉化（apply.py 回写 + 语法校验）
  I->>A: 6 AGENTS.local.md
  I-->>U: 完成，mod 热重载
```

## 目录结构

```text
musey-herdr-theme/
├── layouts/
│   └── musey-herdr-theme.json   唯一主题布局：左侧栏 + 主窗格 + 右侧面板
├── mods/
│   └── hc-templates/            模板面板：角色模板 / 提示词模板两块
├── templates/                   自研角色模板（当前为空，试用集由脚本装）
├── skills/                      14 个自研常驻技能（装到 ~/.codex/skills）
├── i18n/
│   ├── files/herdr.json         这个分区负责哪些界面文件
│   └── zh/
│       ├── herdr.json           英文 → 中文译文表（共 465 条）
│       └── herdr.src.json       当前抽取到的候选文案（98 条）
├── tools/
│   ├── extract.py / clean.py    抽取、过滤界面文案
│   ├── apply.py                 译文回写界面源码，改完 node --check
│   ├── patch_tabs.py            给内置 sheet-tabs 插入「模板」按钮
│   ├── dispatch/                批量派工器 + manifest
│   ├── install-community-templates.sh  装社区角色模板试用集
│   └── acceptance/              五个验收脚本 + run-all.sh
├── bin/
│   └── musey                    终端优先 CLI
├── docs/
│   ├── assets/                  logo（浅色 / 深色 / 通用）
│   ├── screenshots/             真实界面截图
│   ├── 终端手册.md              纯命令行用法
│   ├── 需求台账.md              需求逐条状态
│   ├── 调度协议.md              派工协议与实测数据
│   ├── 提示词分层.md            模板 / 技能 / 约定的分层依据
│   ├── 待办与评审方案.md        thinkrail 与生态调研结论 + 面板方案
│   ├── 本机约定.md              装成 ~/.config/herdr-app/AGENTS.local.md
│   └── 开发条例.md              全局开发硬规矩
├── .github/workflows/
│   └── acceptance.yml           验收 CI
├── install.sh                   一键安装 / 恢复
└── LICENSE
```

## 命令速查

**终端入口**（`install.sh` 后 `musey` 已在 PATH 上）

```bash
musey doctor                      # 自检工具链、模板、技能、残留项
musey templates                   # 列出本机可用的角色模板（按组）
musey new login                  # 建 worktree + feat/login 分支
musey run implement "任务书…"      # 起一个角色 agent，打印地址
musey ls                          # 列出本项目的 agent
musey watch feat-login            # 跟看输出（ctrl-c 脱离）
musey wait feat-login             # 等它跑完，打印最后 40 行
musey send feat-login "再加一条"   # 给运行中的 agent 追加指令
musey results feat-login          # 打印最后一条 RESULT
musey stop feat-login             # 结束进程
musey rm feat-login               # 删除已结束 agent 的终端记录
```

**底层命令**（`hc` 是 herdr-core 的命令行）

```bash
hc templates                      # 列出本机可用的角色模板
hc run --bg --name feat-login --cwd ~/work/myrepo \
  implement "目标：登录页加手机号验证码。
文件域：src/auth/**、src/pages/login/**，禁止碰其它目录。
验收：npm test -- auth 全绿。"

hc ls --table                     # 列出活着的终端
hc wait feat-login                # 等它跑完
hc read feat-login --lines 100    # 读屏幕与历史
hc kill feat-login && hc rm feat-login
```

**常用命令**

| 命令 | 作用 |
| --- | --- |
| `hc templates` | 列出本机可用的角色模板 |
| `hc run --bg --name <n> --cwd <dir> <模板> "任务"` | 后台起一个角色，名字要唯一 |
| `hc ls --table` / `hc get <n>` | 看终端列表 / 单个状态 |
| `hc wait <n>` | 等一个终端结束（默认 180 秒只是回来看一眼） |
| `hc read <n> --lines <n>` | 读终端滚屏历史 |
| `hc send <n> "..."` / `hc interrupt <n>` | 给运行中的 agent 追加指令 / 打断 |
| `hc kill <n>` / `hc rm <n>` | 结束进程 / 删除记录 |
| `hc ls --all` / `hc keep <t>` / `hc server restart` | 找回丢失的终端 / 重启 core |
| `herdr-app do layout.switch --name musey-herdr-theme` | 切换主题布局 |
| `herdr-app do mod.open --name hc-templates` | 单独打开模板面板 |
| `python3 tools/apply.py herdr` | 回写汉化并做语法校验 |
| `tools/dispatch/dispatch.sh <manifest> [并发数]` | 批量派工，跑完输出汇总 |
| `tools/acceptance/run-all.sh` | 跑全部验收脚本 |

**批量派工**

manifest 每行 `名字|任务文件路径|工作目录`：

```text
readme|/tmp/tasks/readme.md
ci|/tmp/tasks/ci.md|/Users/csb/Desktop/musey-herdr-theme
```

```bash
tools/dispatch/dispatch.sh tools/dispatch/manifest.txt 4
```

## 路线图

**已完成**

- 单一主题布局 + 一键安装（`./install.sh`）
- 角色模板层改用社区试用集（8 个），自研重写随试用结果推进
- 14 个自研常驻技能，模板 / 技能 / 约定三层分工
- 角色模板面板（`mods/hc-templates`）：列表、搜索、查看、编辑、直接运行
- 界面汉化流水线：单一 herdr 分区，465 条译文
- 五个验收脚本 + 批量派工器
- 终端入口 `bin/musey`：`doctor` / `templates` / `new` / `run` / `ls` / `watch` / `wait` / `send` / `stop` / `rm` / `results`
- README 重写：徽章、痛点表、真实界面截图、mermaid 架构图、目录树、命令速查、路线图

**进行中**

- 右侧评审块：diff 里选行写评论，一键送回运行中的 agent 终端
- 右侧待办块：读 Codex 会话计划里的 `update_plan`，渲染成待办列表
- 左侧空间 / 工作区树与 worktree 分支名：官方已自带，待与主题布局逐项对齐
- 布局逐元素对齐，不留没对齐的元素

**计划中**

- 真实界面截图补齐：目前只有工作台主界面一张，布局定稿后重截各面板
- CI 接入：`.github/workflows/acceptance.yml` 已在仓库里，等远程跑通后让徽章显示真实状态

## 贡献指南

**提 issue**：描述清楚是哪一步、期望什么、实际什么，附上复现命令和终端输出。

**发 PR**：

1. 从 `main` 切分支，命名 `<类型>/<短横线短语>`（`feat` / `fix` / `docs` / `chore` / `refactor` / `perf`）。
2. 改完跑验收，退出码必须是 0：

   ```bash
   tools/acceptance/run-all.sh
   ```

3. 提交信息写清楚改了什么、为什么这么改。

**改角色模板**：自研模板放 `templates/<名字>.md`，frontmatter 的 `description` 写中文，
正文是给 agent 看的指令。文件名必须和 frontmatter 里的 `name` 完全一致。
社区试用集由 `tools/install-community-templates.sh` 管理，不在仓库里改。

**改界面文案**：在 `i18n/zh/herdr.json` 里补 `{"English": "中文"}`，
然后 `python3 tools/apply.py herdr` 回写，脚本会跑 `node --check`。

## License

[MIT](LICENSE) © 2026 Musey

本仓库全部内容（布局、面板 mod、角色模板、常驻技能、汉化流水线、工具链、文档）均为本项目原创。
运行依赖 Herdr app、herdr-core 与 Codex CLI，它们不属于本仓库。

## 致谢

感谢每一位在终端里一起熬夜排障、逐行审代码、把「这个能不能自动化」从疑问变成脚本的人。
