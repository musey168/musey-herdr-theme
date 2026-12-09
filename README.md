# herdr-workbench

把 Herdr 当 AI 编码工作台的这套配置：布局、角色模板、界面汉化、个人约定，全部可一键恢复。

## 这套东西解决什么

| 问题 | 做法 |
| --- | --- |
| Herdr 界面全是英文 | mod 层是 JS，直接汉化；Herdr 本体是 Rust 单二进制，无 i18n，改不了 |
| 每次起 reviewer / implement 都要手打一长串 | 34 个角色模板，`hc run <名字> "任务"` 一句话起人 |
| 布局、模板散落各处没法维护 | 全部收进本仓库，`install.sh` 一键恢复 |

## 目录

```
layouts/          main.json / cockpit.json（Herdr 布局，含模板面板节点）
templates/        34 个角色模板（与 ~/.config/herdr-core/templates 同内容）
i18n/
  zh/*.json       英文 -> 中文对照表，分 herdr / cockpit1-3 四个分区
  files/*.json    每个分区负责哪些 mod 文件
  templates_zh.json  34 个模板的中文描述
tools/
  extract.py      从 mod 的 JS 里抽界面文案
  clean.py        滤掉代码碎片
  apply.py        把译文写回 mod 源码（只替换完整字符串字面量，改完 node --check）
  templates_zh.py 换模板 frontmatter 的描述
  sync_templates.py 从 mattpocock 插件缓存重新生成模板
install.sh        一键恢复
AGENTS.local.md   给 Herdr 里跑的 agent 看的本机常驻约定
```

## 用法

```bash
./install.sh
```

Herdr 的 mod 支持热重载，改完 JS 不用重启 app。

## 维护

- **升级 Herdr app**：app 更新可能覆盖内置 mod 的 JS，改完重新跑一次 `./install.sh` 即可。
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
