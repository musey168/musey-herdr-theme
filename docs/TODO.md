# TODO

## 已完成

- [x] Otty 彻底卸载（含 hook / skill / 配置 / 偏好）
- [x] ponytail 开到 ultra 档，插件与 3 个 hook 重新启用（127 报错根因是 otty 的旧 hook）
- [x] `herdr-app --skill` + `hc --skill` 导成 codex skill（`~/.codex/skills/herdr-core`）
- [x] 角色模板 33 个自研重写，描述汉化，装到 `~/.config/herdr-core/templates`
- [x] `~/.config/herdr-app/AGENTS.local.md` 常驻约定
- [x] 界面汉化：只保留 herdr 分区（已译 465 条），cockpit 分区随 cockpit 删除
- [x] GitHub 仓库 `musey168/musey-herdr-theme`（公开，MIT © 2026 Musey）
- [x] 唯一主题布局 `layouts/musey-herdr-theme.json` + 一键 `install.sh`
- [x] 删掉废弃的 main-edited 布局、三个报错远程空间
- [x] 路线收敛到纯自研：cockpit 与全部社区生态 mod 卸载，自研 wt-tree / work-items /
      mod-manager / queue 删除，模板面板保留
- [x] 终端优先入口 `bin/musey`（doctor / templates / new / run / ls / watch / wait /
      send / stop / rm / results）
- [x] 批量派工器 `tools/dispatch/dispatch.sh <manifest> [并发数] [日志目录]`，文件域隔离并行
- [x] 左侧「空间 / 智能体」两栏、worktree 条目与分支名全部由 herdr 官方 mod 提供，
      无需自研

## 进行中

- [ ] 右侧评审块：diff 里选行 → 写评论 → 送回运行中的 agent 终端
- [ ] 右侧待办块：读 Codex 会话里的计划（`update_plan`），做成可勾选清单
- [ ] 布局逐元素对齐 + 点击验证
- [ ] README 按纯自研路线重写并补真实界面截图

## 待做

- [ ] 界面汉化收尾：herdr 分区还剩 89 条未译（命令关键词、产品名、协议值、快捷键类）
- [ ] 提示词分层方案落地（见 `docs/提示词分层.md`，14 留 skill / 19 转模板）
- [ ] 仓库补齐 CI（`.github/workflows/acceptance.yml` 已在配置中，待接推送触发）
- [ ] 需要自研的功能，先确认官方与社区确实没有现成再做
- [ ] thinkrail / herdr 生态两份调研只做了学习整理、未照抄开发，结论分别在
      `docs/thinkrail-调研.md` 与 `docs/herdr-生态调研.md`；要不要落地由后续决定
