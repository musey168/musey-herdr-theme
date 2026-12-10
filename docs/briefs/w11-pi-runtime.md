# W11 员工运行时切 pi + 供应商切 trae-cn

> 2026-12-10：本文涉及的功能已按用户指令删除（LoopForge / 角色模板 / thinkrail 调研 / LoopX 目标面板），本文件仅作历史档案。

## 背景（已核实的事实，别再重新论证）
- 本机 `pi` 1.8.0 在 `~/.local/bin/pi`，provider 是 `magpie`（本地网关 127.0.0.1:3425）。
- magpie 里 `minimax-code/*` 额度已耗尽，pi 用该模型时会在 undici 解压拦截器里崩
  （`TypeError: Cannot read properties of undefined (reading 'bind')`）。已实测 `trae-cn/*` 与
  `codearts/*` 正常，`trae-cn/deepseek-v4.1-flash-max` 实跑 10 秒返回。
- Musey 决定：**总管和所有员工都用 pi，供应商统一用 trae-cn**。不要再用 codex 派工。
- 本机 pi 默认模型已改好：`~/.pi/agent/settings.json` 的 `defaultModel` = `trae-cn/deepseek-v4.1-flash-max`。

## 你要做的事（就这四件，别扩范围）
1. **角色模板 command 换运行时**
   - 本机 11 个角色模板在 `~/.config/herdr-core/templates/*.md`，frontmatter 的 `command: codex --no-daemon`
     全部改成 `pi --model trae-cn/deepseek-v4.1-flash-max`。
   - 同步改仓库 `tools/install-community-templates.sh`（它是模板来源，装出来必须一致）。
   - **只改 `command` 一行**。`description`、正文、正文汉化都**不许动**（另有票做汉化，避免同文件域冲突）。
2. **验收断言**
   - 在 `tools/acceptance/check-musey.sh` 加断言：所有模板 command 的运行时是 `pi`；command 里出现 `trae-cn/`；
     command 里**不得**出现 `minimax-code` / `minimax-cn` / `codearts` / `auto/` / `group/`。
   - 断言要能在没装模板的机器上跑（探针模式，沿用现有做法）。
3. **pi 真跑通 ≥2 个角色（硬要求，不许只做代码级断言）**
   - 用 `musey run <角色> "<任务>"` 至少真跑 2 个角色（例如 `evidence-slice`、`deep-research`），
     确认：Herdr 左侧「智能体」里出现该会话、agent 用 pi 起来且模型是 trae-cn、任务有真实回复、agent 能
     `hc send $HC_TERMINAL_ID` 回报。
   - 留下可复核的证据：`hc ls --table` 输出 + 会话截图（`herdr-app shot`）存到 `docs/screenshots/`。
4. **文档同步**
   - `docs/社区模板.md`：写清运行时=pi、供应商=trae-cn、为什么不用 minimax-code（额度耗尽会导致 pi 崩溃，附错误串）。
   - `docs/开发条例.md`：加一条硬规则——「**所有功能开发完必须用 pi 真跑通**（派工、面板数据、待办回写都要有
     pi 真实会话证据），代码级断言不算验收」。

## 文件域（只准动这些）
- `~/.config/herdr-core/templates/*.md`（11 个 frontmatter 的 command 行）
- `tools/install-community-templates.sh`
- `tools/acceptance/check-musey.sh`
- `docs/社区模板.md`
- `docs/开发条例.md`
- `docs/screenshots/`（新增截图）

**不许动**：`mods/**`、`install.sh`、`layouts/**`、`bin/musey`、`docs/需求台账.md`、`docs/TODO.md`、`docs/需求全量清单.md`。
有人正在改这些文件域，撞了就是返工。

## 汇报
做完用 `hc send $HC_TERMINAL_ID` 回报，附：
1. 11 个模板 command 改完的 `hc templates` / `musey roles --json` 实测输出；
2. `tools/acceptance/run-all.sh` 全部通过的结果（贴末尾统计）；
3. 2 个以上角色 pi 真跑的会话地址 + 截图路径 + 实际回复内容；
4. 明确列出没做的部分和原因。

## 坑（已踩过，别再踩）
- Herdr 改完 mod 必须跑 `./install.sh` 才会进本机。
- bash 3.2 在 UTF-8 locale 下会吃掉中文字面量的一个字节 → 你写的脚本里中文提示会坏，脚本内只用 ASCII 字面量。
- `hc send` 的消息里不要用反引号（zsh 会当命令执行）。
- 用 `hc ls --table` 定位自己的会话地址（codex/pi 里读不到 HC_TERMINAL_ID）。
