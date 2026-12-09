# TODO

## 已完成
- [x] Otty 彻底卸载（含 hook / skill / 配置 / 偏好）
- [x] ponytail 开到 ultra 档，插件与 3 个 hook 重新启用（127 报错根因是 otty 的旧 hook）
- [x] `herdr-app --skill` + `hc --skill` 导成 codex skill（~/.codex/skills/herdr-core）
- [x] mattpocock 全套 40 技能 → 34 个角色模板（~/.config/herdr-core/templates），描述已汉化
- [x] `~/.config/herdr-app/AGENTS.local.md` 常驻约定
- [x] 装上 hc-templates（官方）/ cockpit / herdr-auto-title；卸掉 firstmate / lookout / agent-dashboard / agent-dash
- [x] 界面汉化：mod 层 JS 全量翻译（herdr + cockpit1/2/3 四个分区）
- [x] GitHub 仓库（私有）：musey168/herdr-workbench
- [x] 顶栏 worktree 按钮（新建 / 打开）
- [x] 空间重命名（本机 / WeKnora），不再显示 "~"
- [x] 删掉废弃的 main-edited 布局

## 进行中
- [ ] 模板面板加搜索框（hc-templates mod）
- [ ] 左侧栏加「项目 / 工作区」树 + 「创建工作区」对话框（类似 Codex 桌面版）

## 待做
- [ ] 全部资源升级：codex 本体 + 两个插件市场 + herdr app + herdr-core + cockpit，升级后重刷汉化
- [ ] 汉化收尾：再扫一遍残留英文（Rust 本体的界面文案改不了）
- [ ] 提示词分层方案落地（见 docs/提示词分层.md，14 个留 skill / 20 个改模板 / 插件保留 ponytail）
- [ ] 三个 unreachable 远程机器（chantou-prod / chantou-test / shuning-test）是否从 Herdr 里移除，等用户决定
