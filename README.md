# musey-herdr-theme

Musey 的 Herdr 工作台主题：布局 + 自研 mods + 角色模板 + 界面汉化 + 个人约定，一条 `./install.sh` 全量恢复。

仓库：https://github.com/musey168/musey-herdr-theme

## 一句话说明

Herdr 界面全是英文、起角色要手打命令、配置散在各处。这套东西把这三件事收成一个主题：**布局改名 `musey-herdr-theme`，所有自研功能都挂在这一个布局上**，换机器或升级后跑一次 `install.sh` 就回来了。

## 目录

```
layouts/musey-herdr-theme.json  唯一主题布局（侧栏 + 顶栏 + 模板面板 + worktree）
mods/
  wt/                            顶栏 worktree 按钮 + 新建/打开菜单
  wt-tree/                       左侧「项目 / 工作区」树 + 「创建工作区」对话框
templates/                       34 个角色模板（与 ~/.config/herdr-core/templates 同内容）
i18n/
  zh/*.json                      英文 -> 中文对照表，分 herdr / cockpit1-3 四个分区
  files/*.json                   每个分区负责哪些 mod 文件
  templates_zh.json              34 个模板的中文描述
tools/
  extract.py                     从 mod 的 JS 里抽界面文案
  clean.py                       滤掉代码碎片
  apply.py                       把译文写回 mod 源码（只替换完整字符串字面量，改完 node --check）
  templates_zh.py                换模板 frontmatter 的描述
  sync_templates.py              从 mattpocock 插件缓存重新生成模板
install.sh                       一键恢复
AGENTS.local.md                  给 Herdr 里跑的 agent 看的本机常驻约定
docs/提示词分层.md                skill 与模板的分工方案
docs/TODO.md
```

## 用法

```bash
./install.sh
```

装完切到主题：Herdr 命令面板搜 `musey-herdr-theme`，或 `herdr-app do layout.switch --name musey-herdr-theme`。

## 依赖

- Herdr app（内置 mods 走 `~/.config/herdr-app/mods/`）
- [cockpit](https://github.com/quaresc/cockpit)：左栏智能体/空间/文件面板与它的一堆界面文案，汉化分 cockpit1-3 三个分区。装不装都能用，只是少一块面板。

## 维护

- **升级 Herdr app**：app 更新会重解压内置 mod 的 JS，**汉化会丢**，改完重跑 `./install.sh`。
- **升级 cockpit**：同理，重跑 `./install.sh`。
- **升级 mattpocock 技能**：`python3 tools/sync_templates.py`，中文描述会自动套上。
- **加新译文**：
  1. `python3 tools/extract.py` 重新抽文案
  2. `python3 tools/clean.py <分区>` 生成待译清单
  3. 在 `i18n/zh/<分区>.json` 里补 `{"英文": "中文"}`
  4. `python3 tools/apply.py <分区>` 写回并做语法校验

## 已知限制

- Herdr 本体（标签栏、窗口边框、右键菜单的 Rust 部分）没有中文，官方也没有 i18n 计划。
- 翻译只改 JS mod 里出现的文案；改不动的词（快捷键、产品名、代码里参与比较的常量）保持英文。
- 角色模板的**正文是英文的**（那是给 agent 看的指令），只有列表里显示的描述是中文。
- 改布局必须走 `herdr-app do layout.set`，直接编辑 `~/.config/herdr-app/layouts/*.json` 会被 app 内存里的旧布局盖回去。
