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
[![Templates](https://img.shields.io/badge/角色模板-33-blue.svg)](templates/)
[![Skills](https://img.shields.io/badge/常驻技能-14-blue.svg)](skills/)
[![Stars](https://img.shields.io/github/stars/musey168/musey-herdr-theme?style=social)](https://github.com/musey168/musey-herdr-theme/stargazers)

</div>

---

## 这是什么

`musey-herdr-theme` 是一个终端优先的**工作台主题 + 角色模板体系**，让 Codex CLI 从「一个什么都会一点的助手」
变成「一支有岗位分工的工程团队」。

它解决的三个具体问题：

| 痛点 | 现状 | 本项目的做法 |
| --- | --- | --- |
| 每次都要从零描述需求 | 一句 prompt 承载所有意图，agent 自由发挥 | 33 个角色模板，起点就带上下文、边界和汇报格式 |
| 上下文越用越脏 | 判断方法论和一次性任务混在一起，注意力被稀释 | 14 个常驻技能管「怎么判断」，模板管「干什么活」，两层分开 |
| 活派出去就失联 | 起一个 agent 要手打一长串命令，多个任务互不知情 | 批量派工器一次发一整批，文件域隔离，并行跑完自动汇总 |

适合的场景：一个人（或一个小团队）用终端干活，需要并行推进多个互不重叠的任务，
并且要求每个任务的范围、验收方式和产出形式都是事先说清楚的。

## 快速开始

前置：Herdr app `0.1.21+`、herdr-core `0.1.23+`（命令 `hc`）、Codex CLI `0.175+`。
Python 3 与 Node.js 仅在跑汉化流水线和验收脚本时需要。

```bash
git clone https://github.com/musey168/musey-herdr-theme.git
cd musey-herdr-theme
./install.sh
```

`install.sh` 分六步：主题布局 → 自研 mods → 角色模板 → 常驻技能 → 界面汉化 → 本机约定。
装完在 Herdr 命令面板里搜 `musey-herdr-theme` 切过去，或直接：

```bash
herdr-app do layout.switch --name musey-herdr-theme
```

mod 支持热重载，一般不用重启 app。

## 工作台长什么样

主题布局只有一份 `layouts/musey-herdr-theme.json`：左侧栏（空间 + agent 列表）、中间主窗格、
右侧面板（文件 / 改动 / 角色模板三块）。

```text
┌──────────────┬────────────────────────────────────────┬──────────────────┐
│  空间列表     │  标签栏                                  │  文件 / 改动      │
│              ├────────────────────────────────────────┤                  │
│──────────────│                                        ├──────────────────┤
│  Agent 列表  │            主窗格（终端）                 │  角色模板面板     │
│              │                                        │  （搜索 / 运行）   │
└──────────────┴────────────────────────────────────────┴──────────────────┘
```

另外两个自研面板可以单独打开：`mod-manager`（自研件管理：看每个 mod 和布局装没装、跟仓库差多少）、
`work-items`（工作项：把 issue / PR 变成卡片，点一下就在对应分支的新 worktree 里起一个 agent）。

真实界面截图尚未收录，约定存放在 `docs/screenshots/` 下。

## 核心能力

**角色模板体系**

- `templates/` 下 33 个模板，全部自研：frontmatter 三字段（`name` / `description` / `command`）齐全，
  列表描述是中文。
- 覆盖交付、评审诊断、规划拆解、工程配置、调研写作、对话人机六类场景。
- 模板不占父 agent 的上下文，做完即止；需要跟人来回对稿的角色留在技能层，
  因为子 agent 没法追问用户，只能单向汇报。

**常驻技能分层**

- `skills/` 下 14 个常驻技能：9 个判断类（读一次会改变后续所有动作），5 个对稿类（必须能追问用户）。
- 分层依据是上下文成本，不是功能多少 —— 一次性交付归模板，行为风格归插件。

**终端派工与并行**

- `tools/dispatch/dispatch.sh` 按 manifest 批量起 agent，每批并发数可控，
  跑完自动输出 `名字 / 任务 / 耗时 / 退出码 / 结果` 汇总。
- 协议要点：默认不开 worktree（需要的是文件域不重叠，不是目录隔离）；
  任务书必须写清目标、文件域、验收命令。
- 实测基线：一轮 47 分钟、3 个 worker、5 次返工。改成批处理 + 文件域并行后，
  同等人力下一批从「47 分钟出 3 个半成品」变成「60 分钟出 6 个自验收成品」，约一个数量级。

**可视化面板**

- `mods/hc-templates`：角色模板的列表、查看、编辑、直接运行。
- `mods/mod-manager`：自研件与布局的安装状态、启用开关、版本差异。
- `mods/work-items`：从 issue / PR 直接派工，自动开 worktree 并起 agent。

**界面汉化**

- `i18n/` 下四个分区（herdr / cockpit1-3），共 2752 条已译文案。
- 流水线完整：抽取 → 过滤 → 翻译 → 回写 → `node --check` 语法校验。
- 抽取产物（`i18n/raw.json`、`clean.json`、`all.txt`）不入库，随时可重跑。
- 原始 app 升级会重解压内置 mod 的 JS，汉化会被冲掉，重跑 `./install.sh` 即可恢复。

**验收与 CI**

- `tools/acceptance/` 下五个验收脚本：仓库形象、角色模板、常驻技能、mods、汉化，
  一次跑完输出 PASS/FAIL 汇总，退出码 0 表示全过。
- CI 工作流 `acceptance.yml` 在配置中，徽章位置已预留。

## 架构

```mermaid
graph TB
  subgraph LAYER["提示词分层 · 仓库"]
    T["角色模板 33<br/>templates/*.md"]
    S["常驻技能 14<br/>skills/*/SKILL.md"]
    L["本机约定<br/>AGENTS.local.md"]
  end

  subgraph DISPATCH["派工 · 仓库"]
    M["manifest<br/>名字 / 任务文件 / 工作目录"]
    D["批量派工器<br/>tools/dispatch/dispatch.sh"]
  end

  subgraph WORKBENCH["Herdr 工作台 · 安装态"]
    H["主题布局<br/>layouts/musey-herdr-theme.json"]
    C["Codex CLI agent<br/>hc run 起的后台终端"]
  end

  subgraph PANELS["面板 mods · 安装态"]
    P1["hc-templates"]
    P2["mod-manager"]
    P3["work-items"]
  end

  subgraph TOOLS["工具链 · 仓库"]
    X["汉化流水线<br/>tools/extract、clean、apply"]
    V["验收脚本<br/>tools/acceptance/"]
  end

  M --> D --> C
  T --> C
  S --> C
  L --> C
  H --> P1 & P2 & P3
  X --> H
  V --> T & S
  C --> V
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
  I->>A: 2 自研 mods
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
├── mods/                        自研面板 mod
│   ├── hc-templates/            角色模板：列表 / 编辑 / 运行
│   ├── mod-manager/             自研件管理：安装状态 / 启用 / 差异
│   └── work-items/              工作项：issue / PR → worktree → agent
├── templates/                   33 个自研角色模板（装到 ~/.config/herdr-core/templates）
├── skills/                      14 个自研常驻技能（装到 ~/.codex/skills）
├── i18n/
│   ├── zh/{herdr,cockpit1-3}.json      英文 → 中文译文表
│   └── files/*.json                   每个分区负责哪些 mod 文件
├── tools/
│   ├── extract.py / clean.py    抽取、过滤界面文案
│   ├── apply.py                 译文回写 mod 源码，改完 node --check
│   ├── patch_tabs.py            给内置 sheet-tabs 插入「模板」按钮
│   ├── dispatch/                批量派工器
│   └── acceptance/              五个验收脚本 + run-all.sh
├── docs/                        需求台账、调度协议、终端手册、生态调研
├── install.sh                   一键恢复
└── AGENTS.local.md              给工作台里跑的 agent 看的本机常驻约定
```

## 命令速查

**起一个角色**（`hc` 是 herdr-core 的命令行）

```bash
hc run --bg --name feat-login --cwd ~/work/myrepo \
  implement "目标：登录页加手机号验证码。
文件域：src/auth/**、src/pages/login/**，禁止碰其它目录。
验收：npm test -- auth 全绿。"

hc ls --table                    # 列出活着的终端
hc wait feat-login               # 等它跑完
hc read feat-login --lines 100   # 读屏幕与历史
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
| `herdr-app do mod.open --name <mod>` | 单独打开一个面板 |
| `python3 tools/apply.py <分区>` | 单个分区回写汉化并做语法校验 |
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
- 33 个自研角色模板，列表描述中文
- 14 个自研常驻技能，skill / 模板 / 插件三层分工
- 界面汉化流水线：四个分区、2752 条已译文案
- 三个自研面板 mod：hc-templates / mod-manager / work-items
- 五个验收脚本 + 批量派工器
- README 重写：徽章、架构图、目录结构、命令速查、路线图

**进行中**

- 左侧「项目 / 工作区」树：worktree 带分支名，点开走主窗口标签页
- 右侧评审块与待办块
- 布局对齐与逐元素点击验证
- 界面汉化剩余候选文案（当前 532 条未译）
- CI 工作流 `acceptance.yml` 接入

**计划中**

- 真实界面截图进 README
- 项目头图与 logo 补齐

## 贡献指南

**提 issue**：描述清楚是哪一步、期望什么、实际什么，附上复现命令和终端输出。

**发 PR**：

1. 从 `main` 切分支，命名 `<类型>/<短横线短语>`（`feat` / `fix` / `docs` / `chore` / `refactor` / `perf`）。
2. 改完跑验收，退出码必须是 0：

   ```bash
   tools/acceptance/run-all.sh
   ```

3. 提交信息写清楚改了什么、为什么这么改。

**改角色模板**：直接编辑 `templates/<名字>.md`，frontmatter 的 `description` 写中文，
正文是给 agent 看的指令。文件名必须和 frontmatter 里的 `name` 完全一致。

**改界面文案**：在 `i18n/zh/<分区>.json` 里补 `{"English": "中文"}`，
然后 `python3 tools/apply.py <分区>` 回写，脚本会跑 `node --check`。

## License

[MIT](LICENSE) © 2026 Musey

本仓库全部内容（布局、mods、模板、技能、汉化流水线、工具链、文档）均为本项目原创。
运行依赖 Herdr app、herdr-core 与 Codex CLI，它们不属于本仓库。

## 致谢

感谢每一位在终端里一起熬夜排障、逐行审代码、把「这个能不能自动化」从疑问变成脚本的人。
