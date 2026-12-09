# .github

仓库的 GitHub 配置目录。

## acceptance 工作流

- 文件：`workflows/acceptance.yml`
- 触发：每次 push 与 PR
- 内容：ubuntu 上跑 `tools/acceptance/run-all.sh`（Python 3 + Node 20），输出写进 Actions 的 job summary

### 徽章

根 README.md 由验收脚本管着（不能随意改），需要徽章时把下面这段贴到根 README 顶部：

```markdown
[![acceptance](https://github.com/musey168/musey-herdr-theme/actions/workflows/acceptance.yml/badge.svg)](https://github.com/musey168/musey-herdr-theme/actions/workflows/acceptance.yml)
```

### CI 与本地的差别

CI 机器上没装 Herdr 应用（`~/.config/herdr-app/mods` 不存在），抽取/回写这三步跑不了。
所以 CI 用 `ACCEPTANCE_CI=1` 跑验收：`tools/acceptance/check-i18n.sh` 在该模式下跳过抽取与回写，
改成校验仓库自带的 `i18n/files/*.json` 和 `i18n/zh/*.json`（结构完整、译文非空），
并打印各分区已译/未译条数。本机（macOS）跑验收仍是完整链路。
