# 这台机器的常驻约定

Herdr 每次启动会重写同目录的 `AGENTS.md`，但不会碰这个文件。这里写 Musey 对本机的长期约定，
在 Herdr 里跑的 agent 都应该遵守。

## 机器

- Apple Silicon / **8 GB 内存** / arm64 / macOS 26.2。内存是硬约束，**任何情况下不要让本机卡顿**。
- 重活（编译、构建、全量测试）**发到 Musey 的测试服务器**跑，不要在这台 Mac 上跑。
- **一次只开一个 agent、一个 worktree**。需要并行时先确认内存，worktree 总量控制在 4 个以内。
- 容器档位：2 CPU / 2 GB 内存 / 1 GB swap。不要用 Docker Desktop 的默认档。

## 网络

- 代理统一走 Clash Verge `127.0.0.1:7897`（`ALL_PROXY` / `HTTPS_PROXY` / `HTTP_PROXY` / `PI_PROXY`）。
- GitHub 偶发 TLS 中断（`EOF`、`SSL_ERROR_SYSCALL`）：先重试；连续失败就绕过代理
  `env -u ALL_PROXY -u HTTPS_PROXY -u HTTP_PROXY -u all_proxy -u https_proxy -u http_proxy <命令>`，
  Git 还可以试 `git -c http.version=HTTP/1.1`。
- Node 24 默认不读代理变量，需要 `--use-env-proxy` 或 `NODE_USE_ENV_PROXY=1`。

## 工具链

- Codex 走 Magpie 网关，模型 `minimax-code/MiniMax-M3.1-Flash`；配置文件 `~/.codex/config.toml`。
- Hindsight 记忆插件已装（`hindsight` MCP）。跨会话要查"上次为什么这么定"，搜记忆页而不是猜。
- Herdr 自带角色模板在 `~/.config/herdr-core/templates/`；`hc templates` 可列。

## 干活的规矩

- 回复用简体中文：结论先行、简练直白、专业务实、少表情符号、不要 AI 味。
- 不要编造 API、版本号、平台行为。不确定就查证（官方文档、源码、本机实读）。
- **不要自动 `git commit` / `push` / 部署**，除非 Musey 明确要求。
- 改代码走手术式修改：只动与任务直接相关的部分，不顺手重构、不删无关代码。
- 动代码前先想清楚范围：调用方、测试、fixture、配置、导出，以及会破坏谁的什么数据。

## 汇报

- 被卡住、需要人拍板、或跑完了，都要主动用 `hc send $HC_TERMINAL_ID "<结论>"` 汇报，别静默停住。
- 汇报格式：结论先行，3–6 行，不贴大段日志，路径给全。

## 全局开发条例（硬规矩）

完整版见仓库 `docs/开发条例.md`，摘要：

1. **官方自带的东西不动**：不关、不改、不重造；自研只做官方和社区都没有的。
2. **布局要对齐**，不许有没对齐的元素；改完必须 `herdr-app shot` 自己看截图。
3. **别开发有形无神的垃圾**：开工前先答「业界怎么做 / 官方社区有没有 / 为什么必须自研」。
4. **调研先行**：只出文档，等 Musey 拍板再写代码。
5. **能改中文的全改中文**（产品名、协议值、命令关键词、快捷键除外）。
6. **效率优先，终端优先**：终端 Codex CLI 是主界面；派工用 `tools/dispatch/dispatch.sh`，
   文件域不重叠才并行；提效率结论必须给基线数据 + 收益 + 验证方法。
7. **自己记 todo 或派多个 herdr codex 会话开发**；台账是 `docs/需求台账.md`。
