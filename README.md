<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/logo-light.svg">
  <img src="docs/assets/logo.svg" alt="musey-herdr-theme" width="420">
</picture>

**给 Herdr 装一套中文工作台：左栏干活、顶栏切面板、右栏看账。**

[![CI](https://img.shields.io/github/actions/workflow/status/musey168/musey-herdr-theme/acceptance.yml?branch=main&label=CI)](https://github.com/musey168/musey-herdr-theme/actions/workflows/acceptance.yml)
[![License](https://img.shields.io/badge/license-MIT-2ea44f.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-macOS%20%7C%20Linux-lightgrey.svg)](install.sh)
[![UI](https://img.shields.io/badge/UI-简体中文-1a7f37.svg)](i18n/)
[![Prompts](https://img.shields.io/badge/提示词模板-14-blue.svg)](prompts/)
[![Skills](https://img.shields.io/badge/常驻技能-14-blue.svg)](skills/)
[![Stars](https://img.shields.io/github/stars/musey168/musey-herdr-theme?style=social)](https://github.com/musey168/musey-herdr-theme/stargazers)

</div>

---

## 这是什么

一套装到 **Herdr** 上的中文主题布局 + 自研面板：
官方自带的终端、标签页、空间、会话一个不动，官方没有的那几块（工作区面板、待办账、
提示词模板）由本仓库自己写。

装完你会得到：

- 一个主题布局 `musey-herdr-theme`：左侧栏三段、顶栏三个面板按钮、右侧面板区；
- 3 个自研面板 mod：待办、工作区、模板；
- 14 个提示词模板、14 个常驻技能，以及 465 条界面汉化。

走的是纯自研路线：不装第三方生态 mod，不自己造运行时，agent 跑在官方终端里。

## 快速上手

前置：Herdr app `0.1.21+`、herdr-core（命令 `hc`）`0.1.23+`、`pi` CLI。
Python 3 与 Node.js 只在跑汉化流水线和验收脚本时需要。

```bash
git clone https://github.com/musey168/musey-herdr-theme.git
cd musey-herdr-theme
./install.sh
```

`install.sh` 一共六步，都是覆盖式、幂等的，重跑即恢复：

| 步骤 | 干什么 | 装到哪 |
| --- | --- | --- |
| 1 主题布局 | 拷布局文件，`layout.set` + `layout.switch` | `~/.config/herdr-app/layouts/` |
| 2 自研 mods | 拷 `mods/*` 三个面板，清掉已下线的 mod 与数据 | `~/.config/herdr-app/mods/` |
| 3 提示词模板 | 拷 `prompts/*.md`，清掉本机残留的角色模板 | `~/.config/herdr-core/prompts/` |
| 4 常驻技能 | 拷 `skills/*` | `~/.codex/skills/` |
| 5 界面汉化 | 回写译文，再打三个补丁脚本（顶栏按钮、官方 worktree 入口下线、左栏挂工作区） | 内置 mod 的原位文件 |
| 6 个人约定 | 装 `AGENTS.local.md`，把 `bin/musey` 链到 `~/.local/bin/` | `~/.config/herdr-app/`、`~/.local/bin/` |

装完在命令面板里搜 `musey-herdr-theme` 切过去，或者：

```bash
herdr-app do layout.switch --name musey-herdr-theme
```

mod 支持热重载，一般不用重启 app。**Herdr 每次启动会重新解压内置 mod**，
顶栏按钮和汉化会被冲掉 —— 重跑 `./install.sh` 就回到已知状态。

两个入口：

```bash
musey run "把 README 重写一遍"   # 派一个 pi 会话，打印会话地址
hc ls --table                   # 官方命令：看活着的终端
```

## 界面构成

标注：〔官〕= Herdr 自带，不改不重造；〔研〕= 本仓库自研。

### 左侧栏：在哪干活

<img src="docs/screenshots/readme/01-左侧栏.png" alt="01-左侧栏" width="300">

| 元素 | 来源 | 干什么 |
| --- | --- | --- |
| 空间 | 〔官〕 | 按机器 / 仓库分组的工作位置 |
| 智能体 | 〔官〕 | 当前空间每个终端会话一行，子会话挂在父会话下面 |
| 工作区 | 〔研〕 | `mods/worktrees`：全部检出、分支名、ahead-behind、未提交数；新建 worktree 并建 space；面板内派工；状态点（橙=等你 / 绿=完成 / 红=阻塞 / 灰=空闲）；已归档收起 |

顺序是空间 → 智能体 → 工作区，三段共用同一套间距和字号。

### 顶栏：切面板

<img src="docs/screenshots/readme/02-顶栏面板按钮.png" alt="02-顶栏面板按钮" width="670">

官方标签页在最左边，右边是三个面板按钮：**文件 / 待办 / 模板**。
官方的「变更」按钮已下线，自研的「待办」「模板」接在「文件」之后，图标是同一套彩色卡片。
按钮由 `tools/patch_sheet_tabs.py` 在安装时插进内置 `sheet-tabs`，
不改官方仓库源码。

### 右侧面板：干得怎么样

| 面板 | 来源 | 干什么 |
| --- | --- | --- |
| 文件 | 〔官〕 | 看工作区文件 |
| 待办 | 〔研〕 | `mods/todo`：两个来源分开显示 —— **会话计划**（读 agent 会话里的 todo / `update_plan`，可勾选、可手工加、可回灌 agent）与 **项目账**（只读 `docs/需求台账.md` 与 `docs/TODO.md`，显示编号、状态、原文行号；2026-12-10 起这两份账已清空，项目账一栏是空的） |
| 模板 | 〔研〕 | `mods/hc-templates`：提示词模板一栏，搜索、分组折叠、新建 / 详情编辑 / 还原 / 复制 / 删除；点条目即插进终端输入框 |

**待办**（会话计划 + 项目账）：

<img src="docs/screenshots/readme/03-待办面板.png" alt="03-待办面板" width="600">

**模板**（提示词模板，读写 `~/.config/herdr-core/prompts/`，终端里建的模板界面里立刻能看到）：

<img src="docs/screenshots/readme/06-模板面板.png" alt="06-模板面板" width="600">

> 上面几张截图拍于 2026-12-10 删除「项目 / 需求」「目标」面板之前，顶栏按钮还是五个；
> 重拍排在布局对齐之后（台账 F6）。

### 全景

<img src="docs/screenshots/readme/07-工作台全景.png" alt="07-工作台全景" width="1000">

## 派工

派工入口在**会话里**，不在界面上。总管（你正在对话的那个 agent）看到任务后自己派：

```text
你：把 README 重写一遍，截图要现拍的
总管：musey run "目标… 文件域… 验收…"
      → 子会话出现在左侧「智能体」列表，地址打印在终端
```

底层就一条命令：

```bash
hc run --bg --name <会话名> --cwd <目录> -- pi --model trae-cn/deepseek-v4.1-flash-max "<任务>"
```

`musey run` 会把**父会话地址**自动拼进任务文本，任务书必须写清**目标、文件域、验收命令**——
文件域不重叠才允许并行。子会话默认随父终端一起结束，用 `--outlive-parent` 可以留下。

模板与技能分两层，按上下文成本分，不按功能分：

- **提示词模板**（`~/.config/herdr-core/prompts/`，14 个）：插进对话框的一段话，不自动发送。
- **技能**（`~/.codex/skills/`，14 个）：读一次就改变后续所有动作的判断方法论，随叫随到。
- 子会话没法追问用户，只能单向汇报，所以需要来回对稿的角色留在技能层。

## 架构

```mermaid
graph TB
  subgraph REPO["仓库"]
    L["主题布局<br/>layouts/musey-herdr-theme.json"]
    M["自研面板 3 个<br/>mods/todo · worktrees<br/>hc-templates"]
    T["提示词模板 14<br/>prompts/*.md"]
    S["常驻技能 14<br/>skills/*/SKILL.md"]
    B["终端入口<br/>bin/musey"]
    X["汉化流水线<br/>tools/extract.py · clean.py · apply.py"]
    V["验收脚本 ×5<br/>tools/acceptance/"]
  end

  subgraph RUNTIME["运行态"]
    H["Herdr app 工作台"]
    A["pi agent<br/>hc run 起的终端"]
  end

  L --> H
  M --> H
  X --> H
  B --> A
  T --> A
  S --> A
  A --> H
  V --> L & M & T & S & B & X
```

## 目录结构

```text
musey-herdr-theme/
├── layouts/
│   └── musey-herdr-theme.json   唯一主题布局：左栏 + 主窗格 + 右侧面板区 + 模板列
├── mods/
│   ├── todo/                    待办面板：会话计划 + 项目账
│   ├── worktrees/               左侧栏「工作区」面板
│   └── hc-templates/            模板面板：提示词模板
├── prompts/                     14 个提示词模板，点一下插进对话框
├── skills/                      14 个自研常驻技能（装到 ~/.codex/skills）
├── i18n/
│   ├── files/herdr.json         这个分区负责哪些界面文件
│   └── zh/herdr.json            英文 → 中文译文表（465 条，未译 0）
├── tools/
│   ├── extract.py / clean.py    抽取、过滤界面文案
│   ├── apply.py                 译文回写界面源码，改完 node --check
│   ├── patch_sheet_tabs.py      顶栏按钮一次改完（变更→待办/模板）+ 统一图标
│   ├── patch_worktree_menu.py   下线官方 worktree 入口
│   ├── patch_layout_worktrees.py 把「工作区」挂进左栏
│   ├── clean_shared_keys.py     清掉 shared.json 里已删 mod 的死键
│   ├── panel-icons/             顶栏按钮用的图标
│   └── acceptance/              五个验收脚本 + run-all.sh
├── bin/musey                    终端优先 CLI
├── docs/
│   ├── 功能总览.md              三栏功能清单与官方 / 自研标注
│   ├── 终端手册.md              纯命令行用法
│   ├── 需求台账.md              全部需求 + 状态（进度真相源）
│   ├── 需求全量清单.md          你提过的每一条需求（含已扔掉的）
│   ├── TODO.md                  未完成清单（待办面板读的就是它）
│   ├── 当前状态与续作指南.md    现状快照 + 下一步怎么开工（给下一个会话读）
│   ├── 调度协议.md              派工协议与实测数据
│   ├── 开发条例.md              全局开发硬规矩
│   ├── 本机约定.md              装成 ~/.config/herdr-app/AGENTS.local.md
│   ├── 提示词分层.md            提示词 / 技能 / 规则怎么分层
│   ├── 提示词模板.md            14 个提示词模板清单
│   ├── worktree面板.md          工作区面板的设计与取舍
│   ├── 会话与worktree布局调研.md 信息架构调研（含已删除功能的考证）
│   ├── herdr-生态调研.md        Herdr 生态开源项目盘点（含已删除功能的考证）
│   ├── 待办与评审方案.md        待办面板方案（含已删除功能的考证）
│   ├── 审计-功能盘点.md        冗余 / 重复 / 缺失 / 做完度盘点（删除前版本）
│   ├── 审计-pi对接.md          各面板与 pi 的对接实测（删除前版本）
│   ├── 服务器清单.md            三台远程机器的信息
│   ├── briefs/                现成任务书，派工直接引用（历史档案）
│   ├── 侦察/                   Herdr mod API 速查
│   ├── assets/                 logo（深浅色两版）
│   └── screenshots/             真实界面截图（readme/ 里是本文引用的几张，目录里还有旧版留档）
├── .github/workflows/
│   └── acceptance.yml           验收 CI
├── install.sh                   一键安装 / 恢复
└── LICENSE
```

## 验收

```bash
bash tools/acceptance/run-all.sh
```

五个脚本依次跑，最后再跑一遍 `node --test mods/*/*.test.js`（当前 78 项断言），
输出 PASS/FAIL 汇总，退出码 0 表示全过：

| 脚本 | 查什么 |
| --- | --- |
| `check-repo.sh` | 仓库形象：MIT 协议、无上游品牌痕迹、只有一个布局、README 含主题名与架构图 |
| `check-skills.sh` | 14 个技能的 SKILL.md 结构与描述 |
| `check-mods.sh` | 三个 mod 的 mod.json、入口文件、单测、顶栏图标齐全 |
| `check-musey.sh` | `musey` 只剩一条派工路径：默认模型是 pi + `trae-cn/`、禁用耗尽供应商、不再读角色模板目录、面板不抢焦点 |
| `check-i18n.sh` | 抽取回写流水线可跑、未译数不增长 |

CI 跑的是同一套：`.github/workflows/acceptance.yml`，本地用 `ACCEPTANCE_CI=1` 复现。

## 开发条例摘要

完整版见 [`docs/开发条例.md`](docs/开发条例.md)，这里只留会被验收抓到的几条：

- **官方自带的东西不动**：空间、智能体列表、终端标签页、文件面板一律不关不改不重造；
  自研只做官方和社区都没有的东西。
- **布局要对齐**：面板里的元素共享同一套间距、字号、边框、圆角、hover 态；新增块挂进
  `layouts/musey-herdr-theme.json`，不新开布局；按钮优先复用官方 `sheet-tabs` 的画法。
- **能改中文的全改中文**：mod 文案、面板、按钮、提示、模板描述、技能描述、CLI 输出、文档。
  只保留产品名、协议值、命令关键词、快捷键、代码片段。
- **要有证据**：提速、重构、架构调整必须给「现状基线 → 方案 → 预期收益 → 验证方法」；
  功能开发完必须真跑通一遍，代码级断言不算验收。
- **派工**：任务书写清目标、文件域、验收命令；文件域不重叠才允许并行；一个项目同时最多 4 个 worktree。

## 贡献

提 issue 请写清哪一步、期望什么、实际什么，附复现命令和终端输出。

发 PR：从 `main` 切分支，命名 `<类型>/<短横线短语>`（`feat` / `fix` / `docs` / `chore` / `refactor` / `perf`），
改完 `bash tools/acceptance/run-all.sh` 退出码必须是 0。

改提示词模板：放 `prompts/<名字>.md`，frontmatter 的 `name` 必须和文件名完全一致。

改界面文案：在 `i18n/zh/herdr.json` 里补 `{"English": "中文"}`，然后 `python3 tools/apply.py herdr`，
脚本会跑 `node --check`。

## License

[MIT](LICENSE) © 2026 Musey

本仓库内容（布局、面板 mod、提示词模板、常驻技能、汉化流水线、工具链、文档）均为本项目原创。
运行依赖 Herdr app、herdr-core 与 pi，它们不属于本仓库。
