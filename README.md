<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/logo-light.svg">
  <img src="docs/assets/logo.svg" alt="musey-herdr-theme" width="420">
</picture>

**把 Herdr 变成属于你的 AI 编码工作台。**

中文界面 · 角色模板 · 提示词分层 · 一条命令全量恢复

[![MIT](https://img.shields.io/badge/license-MIT-2ea44f.svg)](LICENSE)
[![Herdr](https://img.shields.io/badge/Herdr-0.1.21%2B-8b5cf6.svg)](https://herdr.dev)
[![Codex](https://img.shields.io/badge/Codex-0.175.0%2B-6a4bce.svg)](https://github.com/openai/codex)
[![macOS](https://img.shields.io/badge/macOS-*-lightgrey.svg)](https://www.apple.com/macos/)
[![Linux](https://img.shields.io/badge/Linux-*-lightgrey.svg)](https://www.kernel.org/)
[![中文](https://img.shields.io/badge/UI-简体中文-1a7f37.svg)](i18n/)
[![Stars](https://img.shields.io/github/stars/musey168/musey-herdr-theme?style=social)](https://github.com/musey168/musey-herdr-theme/stargazers)
[![License](https://img.shields.io/github/license/musey168/musey-herdr-theme.svg)](LICENSE)

</div>

---

## 这是什么

Herdr 是一个能开终端、开面板、开并行 agent 的工作台，但出厂是英文界面、配置散落各处、
每次起一个 reviewer 都要手打一长串命令。

`musey-herdr-theme` 把这些收成一个**主题**：一个布局、一套中文界面、一批角色模板、
一层提示词分工，加一条 `./install.sh` 全量恢复。换机器、升级 Herdr、重装系统，一条命令回到原样。

| 你要的事 | 以前 | 现在 |
| --- | --- | --- |
| 看懂界面 | 全英文，菜单、弹窗、状态都是英文 | 界面汉化，剩下的是产品名和快捷键 |
| 起一个角色 | 手打 `hc run --bg --cwd … claude "…"` | `hc run --bg --name review reviewer "看 diff"` |
| 40 个技能打架 | 全挂在插件里，描述互相重叠，模型常挑错 | 14 个留 skill、20 个转模板、插件只留行为风格 |
| 界面改坏了 | 改在散落各处，找不到源头 | 全部进版本库，`git diff` 就是你改了什么 |

## 特性

**界面**
- **中文界面**：Herdr 自带 mods + cockpit 面板共四个分区、1500+ 条文案，全部走可维护的译文表
- **唯一主题布局**：所有自研功能挂在 `musey-herdr-theme` 一个布局上，不散落在多个布局里
- **一键恢复**：`./install.sh` 装布局、mods、模板、汉化、个人约定，五步走完

**角色与提示词**
- **34 个角色模板**：本项目自研，`hc run` 一句话起人，列表描述全中文
- **提示词分层**：父 agent 只留 14 条判断类技能描述，其余 20 个转成独立模板，触发冲突少一半
- **个人约定**：`AGENTS.local.md` 写这台机器的硬规矩（代理、内存红线、汇报格式），Herdr 里的 agent 都读

**工程**
- **可维护**：汉化有抽取 → 过滤 → 翻译 → 回写 → 语法校验的完整流水线
- **可升级**：Herdr app 更新会重解压内置 mod，汉化会丢 —— 重跑 `./install.sh` 即可
- **有归属**：MIT 协议，作者 Musey

## 架构

```mermaid
graph TB
  subgraph 源码["仓库 · musey-herdr-theme"]
    L["layouts/<br/>唯一主题布局"]
    M["mods/<br/>自研功能"]
    T["templates/<br/>34 个角色模板"]
    S["skills/<br/>14 个常驻技能"]
    I["i18n/<br/>中文对照表"]
    X["tools/<br/>汉化与生成流水线"]
  end

  subgraph 产物["安装态 · ~/.config"]
    H["herdr-app<br/>布局 + mods"]
    C["herdr-core<br/>34 个模板"]
    K["~/.codex/skills<br/>14 个常驻技能"]
  end

  X --> L & M & T & I
  L --> H
  M --> H
  T --> C
  S --> K
  I --> H
```

一次安装的执行链：

```mermaid
sequenceDiagram
  participant U as 你
  participant S as install.sh
  participant A as ~/.config/herdr-app
  participant C as ~/.config/herdr-core
  participant K as ~/.codex/skills
  U->>S: ./install.sh
  S->>A: 1 主题布局（layout.set + layout.switch）
  S->>A: 2 自研 mods
  S->>C: 3 角色模板
  S->>K: 4 常驻技能
  S->>A: 5 界面汉化（apply.py 回写 + 语法校验）
  S->>A: 6 AGENTS.local.md
  S-->>U: 完成，mod 热重载，不用重启 app
```

## 安装

前置：Herdr app `0.1.21+`（[herdr.dev](https://herdr.dev)）、herdr-core `0.1.23+`、
[Codex CLI](https://github.com/openai/codex) `0.175+`。cockpit 可选，装了多一块智能体面板。

```bash
git clone https://github.com/musey168/musey-herdr-theme.git
cd musey-herdr-theme
./install.sh
```

装完切到主题：Herdr 命令面板搜 `musey-herdr-theme`，或

```bash
herdr-app do layout.switch --name musey-herdr-theme
```

## 目录

```
musey-herdr-theme/
├── layouts/
│   └── musey-herdr-theme.json   唯一主题布局：左侧栏 + 顶栏 + 右侧面板
├── mods/                          自研 mod（功能挂载点）
├── templates/                     34 个自研角色模板（与 ~/.config/herdr-core/templates 同内容）
├── skills/                        14 个自研常驻技能（装到 ~/.codex/skills）
├── i18n/
│   ├── zh/*.json                  英文 → 中文对照表，分 herdr / cockpit1-3 四个分区
│   ├── files/*.json               每个分区负责哪些 mod 文件
│   └── templates_zh.json          模板列表的中文描述
├── tools/
│   ├── extract.py                 从 mod 的 JS 里抽界面文案
│   ├── clean.py                   滤掉代码碎片
│   ├── apply.py                   译文写回 mod 源码，改完 node --check
│   ├── templates_zh.py            换模板 frontmatter 的描述
│   └── patch_tabs.py              给内置 sheet-tabs 插入「模板」按钮
├── install.sh                     一键恢复
├── AGENTS.local.md                给 Herdr 里跑的 agent 看的本机常驻约定
└── docs/                          提示词分层、thinkrail 调研、TODO
```

## 用法

**起一个角色**

```bash
hc run --bg --name review --cwd ~/work/repo reviewer "看 diff，只报问题"
hc run --bg --name ship  --cwd ~/work/repo pr        "准备这个 PR"
```

**加自己的角色**：在 `~/.config/herdr-core/templates/` 放一个 Markdown，frontmatter 写
`name` / `description` / `command`（`codex --no-daemon`），正文写角色和汇报方式即可。

**改界面**：见下面的维护流程。

## 维护

**升级 Herdr app**：app 更新会重解压内置 mod 的 JS，**汉化会丢**。改完重跑 `./install.sh`。

**加译文**

```bash
python3 tools/extract.py                      # 抽文案
python3 tools/clean.py herdr                  # 滤噪音，产出待译清单
# 在 i18n/zh/herdr.json 里补 {"English": "中文"}
python3 tools/apply.py herdr                  # 回写并做 node --check
```

**改角色模板**：直接编辑 `templates/<名字>.md`，frontmatter 里 `description` 写中文，
正文是给 agent 看的指令（保持英文或中文均可，agent 两种都读）。

## 路线图

- [x] 单一主题布局 + 一键安装
- [x] 界面汉化（herdr / cockpit 四分区）
- [x] 34 个角色模板 + 提示词分层
- [ ] 左侧「项目 / 工作区」树：worktree 带分支名、点击进主窗口 tab
- [ ] 右侧评审块与 TODO 块（取自 thinkrail 的交互）
- [ ] thinkrail 能力盘点与取舍（见 `docs/thinkrail-调研.md`）

## 许可证

[MIT](LICENSE) © 2026 Musey

本仓库全部内容（布局、mods、模板、技能、汉化流水线、文档）均为本项目原创。
运行依赖 Herdr app 与 herdr-core，它们不属于本仓库。
