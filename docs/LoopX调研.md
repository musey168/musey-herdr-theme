# LoopX 调研

调研对象：<https://github.com/loopx-project/loopx>（Python + TypeScript，Apache-2.0）
调研时间：2026-12-09
调研方式：`git clone --depth 1` 到本地 `/tmp/loopx-src`，逐文件读源码 + 文档；下列每条结论都带出处。
查不到的一律写「查不到」，不做推断。

> 本文所有路径都相对 LoopX 仓库根目录，行号对应 clone 时的 `main`。

## 0. 一句话

LoopX 是一个**独立于任何 agent 框架的「长周期工作状态层」**：你给它一个目标，它把目标、可验收的结果条目、
人做的决策、证据、每一次执行的收据都持久化在本地，让工作在跨会话、跨运行时、跨重启之后还能继续，而且
**完成与否由验证命令或人工确认判定，不由 agent 自己宣布**。

出处：`README.md:7`（"Start with one goal. Keep long-running agent work verifiable."）、
`README.md:11`（"An open, harness-neutral control plane for 24/7 always-on agents across Codex, Claude Code,
DeepSeek Harness and other runtimes—scaling from local SQLite workflows to multi-agent teams."）。

## 1. 它解决什么问题

### 1.1 定位

LoopX 自己给的定位是「harness-neutral control plane」：agent 运行时负责跑模型，LoopX 负责保存让活能继续下去的状态。

出处：`README.md:11`；README "Why LoopX" 一节明确写 "Your Agent runtime supplies the model and tools.
LoopX's durable state layer preserves goals, acceptance, decisions, ownership and evidence across sessions and
runtimes for engineering, research and operations."

它自己的心智模型叫「agent-native Kanban」：卡片带身份、权限、证据和续跑信息；移动卡片是受校验的算子
（claim / gate / monitor / writeback）；看板只是投影，真相在 LoopX 状态里。
出处：README "Advanced: how the control layer works and where it fits" 一节
（引用 `docs/development/control-plane-course/00-concept-primer.md`）。

### 1.2 目标用户

从 README 的 "LoopX is useful when you run:" 列表看，主要是四类人：

- 跑多天工程 / 研究 / benchmark / 实验目标的人；
- 需要保住 scope、证据、评审状态才能循环的 issue / PR 流水线；
- 做定时心跳或监控任务的人；
- 需要 owner / 安全 / 发布 / 隐私闸门的人。

出处：README "Why LoopX" 一节的 bullet 列表。

### 1.3 和现有工具的差别

| 工具 | 它管什么 | 和 LoopX 的差别（依据 LoopX 自己的说法） |
| --- | --- | --- |
| Claude Code / Codex CLI | 跑一个会话的模型与工具 | LoopX **不**是 agent 框架，也不跑模型；它保留跨会话的状态。出处 README "Why LoopX"："It is not another agent framework or a provider-specific orchestration runtime." |
| tmux / 编排类工具 | 进程与窗口的生命周期 | LoopX 管的是**语义状态**（目标、验收、决策、证据），不是进程。出处：`docs/architecture.md:5-11` 六层结构。 |
| cron / 定时脚本 | 到点就跑 | LoopX 把「能不能跑」变成受配额与闸门约束的判定：`loopx quota should-run`。出处：README "Operating and Recovery"；`docs/quota-allocation.md`。 |
| Todo 工具（列清单） | 列出要做什么 | LoopX 的 Todo 带 `status`（open/done/blocked/deferred）、`claimed_by`、`decision_scope`、`evidence`、`completion_validation_*`，完成需要验证。出处：`loopx/control_plane/coordination/coordination_state_contract_v0.json` 的 `todo_read_record.fields`。 |

结论：LoopX 的差异点不是「更会跑 agent」，而是**「什么算完成」由外部证据决定，不由 agent 自述决定**。

## 2. 完整功能模块清单

下表按 README + 文档目录 + CLI 命令目录三个来源合并去重。「对我们有没有用」按本次集成（面板 + 本地存储 +
与终端交互）的口径判断。

| 模块 | 干什么 | 面向谁 | 对我们有没有用 |
| --- | --- | --- | --- |
| Registry（目标登记表） | 列出所有目标、仓库、adapter、权限源、状态、guards | 运维 / 多目标 | 抄思想（一张表看清所有目标），不抄实现 |
| Goal state（目标状态文件） | 一个目标的活动状态 | agent + 人 | 抄：目标有标题 / 描述 / 截止 |
| Run log / Run history | 每次执行的 JSON / Markdown 报告与紧凑索引 | agent / 看板 | 不抄：我们不做后台执行 |
| Status / attention queue | 首屏摘要：现在需要谁动手 | 人 | 抄：顶部汇总条 |
| Compute quota | 本地策略：每个目标能自动烧多少算力 | 运维 | 不抄：无自动执行 |
| Turn 协议（Decide→Execute→Validate→Commit） | 一次 turn 的受控执行与结算 | agent 运行时 | 不抄执行；抄「验证后才算完成」这条判定原则 |
| Goal acceptance（验收合同） | 目标级 criteria + `validation_argv` + 验证回执 | 人 + agent | **重点抄**：结果条目带验收标准与验证回执 |
| Owner-pinned oracle | 由 owner 钉住 checker（脚本 + 文件 sha256）作为独立检查 | 严谨验证 | 抄思想（证据要有来源），不抄 sha256 钉住机制 |
| Requirement 状态（failed/held/stale/partial/unverified/accepted） | 验收条款的细粒度状态 | 人 | 抄：结果条目有「待验 / 依据过期 / 已验收」等状态 |
| Todo 状态机（open/done/blocked/deferred）+ 优先级 P0–P4 | 工作项状态与优先 | agent | 抄状态名，砍掉优先级 |
| Claim / Lease / handoff mode | 同一条活的归属、租约、交接（legacy / soft_claim / hard_lease） | 多 agent | 不抄：无并发 agent 编排 |
| Decision scope（决策作用域） | 决定按 action/lane/goal/project/global 哪一层生效；kind 分 private_read/write_scope/resource/production/public_claim/direction/other | 人 + agent | 抄「有需要人拍板的东西」这层概念，不抄作用域体系 |
| User gates（人工闸门） | owner / safety / publication / private-data 闸门 | 人 | 抄：完成必须人工确认这一档 |
| Evidence ledger（agent-scoped evidence） | 每个 agent 的证据账本 | 审计 | 抄：证据要挂在具体条目上 |
| Quota / scheduler hint / cadence | 决定这次该不该跑、多久后再跑 | 运维 | 不抄 |
| Guarded Heartbeat / presets | 心跳唤醒与定时预设（daily-triage、changelog-draft、pr-watch） | 运维 | 不抄 |
| Reward Memory | 把反馈接到下一次尝试 | 研究者 | 不抄 |
| Explore | 带评测 / 基线的假设探索图 | 研究者 | 不抄 |
| Periodic Report | 定期产出报告 + 收据 | 运维 | 不抄 |
| Issue Fix / Change Quality / Integration Branch / Progress-Review Sentinel | 把通用原语打包成「一件事一条流水线」的能力 | 工程团队 | 抄「能力包 = 一个可验收结果」这个抽象，不抄实现 |
| Capability / Provider / Extension 三层 | 能力契约、真实外部调用、可插拔扩展的安装 / 升级 / 回滚 | 集成者 | 不抄：我们不接外部系统 |
| Host adapters（Codex App/CLI、Claude Code、DSH、OpenCode、KunlunCode、Pi、ZCode、agy、Kiro、custom） | 各种 agent 宿主的接入 | 集成者 | 不抄：我们不接管 agent |
| Worker bridge / OAR | 通用 agent 运行器桥 | 集成者 | 不抄 |
| Lark / Feishu 投影、GitHub 监听、IM inbox | 把目标和看板投影到 IM / 外部系统 | 团队 | 不抄（明确排除） |
| Personal Agent Workspace（Workbench / Dashboard / Desktop App） | 人看的完整工作台 | 人 | 抄界面分层（Overview / Needs you / Now / Results） |
| `loopx dash` 单页面板 | 一个命令起一个 loopback 面板看全局进度 | 人 | 抄「只显示信号，不显示控制面机制」的取舍原则 |
| Session dash 面板设计 | 明确说「内部机制不渲染，对操作者是噪音」 | 人 | 抄这条原则 |
| Usage ping / first-run-report | 匿名使用统计 | 官方 | 不抄（我们不做遥测） |
| `loopx check` / doctor / canary / benchmark / regression | 质量门与评测 | 维护者 | 不抄 |

出处（逐条）：

- 六层控制面：`docs/architecture.md:5-11`。
- 验收合同：`loopx/control_plane/goals/acceptance_contract.ts:19-79`；CLI `loopx goal-acceptance`：
  `loopx/cli_commands/goal_acceptance.py:28`。
- owner-pinned oracle：`loopx/control_plane/goals/acceptance_oracle.ts:1-4`、`:30-36`。
- Todo 状态：`loopx/control_plane/todos/text.py:96-107`；Todo role / task_class：同文件 `:59-64`、`:469-470`。
- Todo 优先级：`loopx/control_plane/coordination/coordination_state_contract_v0.json` 的 `todo_priority.values`。
- decision scope kind / granularity：`docs/reference/glossary.md` 条目 `todo_decision_scope_granularity`、
  `todo_decision_scope_kind` → `loopx/control_plane/todos/contract.py:120-137`。
- handoff mode：`docs/reference/glossary.md` 条目 `handoff_mode` → `loopx/control_plane/coordination/authority_core.py`。
- turn 四阶段：`docs/reference/protocols/loopx-turn-v0.md:92-110`。
- 能力目录：`loopx/capabilities/README.md`（README "Capabilities" 一节逐条指向）。
- host adapters 一览：README "Other hosts, loop drivers and custom runners" 表格。
- 界面分层 Direction / Needs you / Now / Results：`docs/guides/personal-workspace-user-guide.md:503-505`。
- session dash 明确不渲染控制面机制：`docs/product/surfaces/session-dash-panel-design.md:14-22`。

## 3. 数据模型

### 3.1 实体与关系

```mermaid
graph TD
  R["Registry registry.json / registry.global.json<br/>goals[]: id, status, repo, state_file,<br/>authority_sources, coordination.registered_agents,<br/>spawn_policy, quota, guards"]
  G["Goal<br/>objective, non_goals, acceptance, lifecycle"]
  T["Todo<br/>todo_id, status(open/done/blocked/deferred),<br/>priority, role, claimed_by, decision_scope,<br/>evidence, completion_validation_*"]
  AC["AcceptanceDocument<br/>objective, non_goals, criteria[], bindings[]"]
  CR["AcceptanceCriterion<br/>id, description, validation_argv,<br/>validation_timeout_seconds, validation_files[], oracle?"]
  AV["AcceptanceVerification<br/>operation_id, contract_revision, work_digest,<br/>results[{criterion_id, passed, exit_code}]"]
  TU["Turn<br/>turn_key, turn_instance_id, host, mode"]
  TR["TurnJournal / receipt<br/>in_progress→committed/failed"]
  EV["Evidence<br/>Todo.evidence 字段 / oracle output_refs"]

  R --> G
  G --> AC
  AC --> CR
  G --> T
  T --> TU
  AC -. bindings{todo_id → criterion_ids} .-> T
  TU --> TR
  CR --> AV
  TU --> AV
  AV --> EV
  T --> EV
```

### 3.2 Goal

Registry 里一条 goal 的字段（节选自 `examples/registry.example.json:5-95`）：

```json
{
  "id": "example-project-goal",
  "domain": "knowledge-work-control-plane",
  "status": "active",
  "repo": "/path/to/project",
  "state_file": ".loopx/goals/example-project-goal/ACTIVE_GOAL_STATE.md",
  "authority_sources": [{ "kind": "goal_doc", "path": "docs/GOAL.md", "role": "canonical_goal_document" }],
  "adapter": { "kind": "example_adapter_v0", "status": "connected" },
  "spawn_policy": { "mode": "multi_subagent", "allowed": true, "max_children": 3 },
  "coordination": { "registered_agents": ["codex-main-control"], "agent_model": "peer_v1",
                   "write_scope": ["docs/**"], "requires_parent_approval": ["write", "publish"] },
  "execution_profile": { "cadence": "bounded_progress_segment",
                         "must_include": ["coherent_artifact", "targeted_validation", "state_writeback"],
                         "spend_rule": "spend_only_after_artifact_validation_writeback" },
  "guards": ["read-only by default", "..."],
  "quota": { "compute": 0.5, "window_hours": 24 }
}
```

写入入口在 `loopx/bootstrap.py:288-323`，注册时 `status` 固定写 `"active"`（`:292`）。
**Goal 状态机查不到**：`loopx/control_plane/goals/artifact_lifecycle.py:44-54` 里的
`starting / qualifying / waiting_owner / closing / closed` 与终态集合都是**投影**，不是存储字段。

目标级验收文档（`loopx/control_plane/goals/acceptance_contract.ts:34-45`）：

```ts
export interface AcceptanceDocument extends JsonObject {
  outcome_id?: string;
  scope?: AcceptanceScope;                    // all_advancement | goal | selected_work
  objective: string;
  non_goals: string[];
  criteria: AcceptanceCriterion[];
  bindings: {todo_id: string; criterion_ids: string[]}[];
}
```

### 3.3 Todo

LoopX 的 Todo 记录非常重。规范字段清单在
`loopx/control_plane/coordination/coordination_state_contract_v0.json:4-88` 的 `todo_read_record.fields`（约 85 个），
必填只有 8 个：`schema_version, todo_id, role, status, done, text, archive_state, source_section`。

跟「可验证完成」直接相关的字段：
`status`、`claimed_by`、`decision_scope`、`decision_outcome`、`evidence`、
`completion_validation_required`、`completion_validation_sha256`、`completion_validation_revision`、
`completion_receipt_id`、`completion_result`、`completion_turn_key`、`superseded_by`。

### 3.4 验收条款与验证回执

`loopx/control_plane/goals/acceptance_contract.ts:19-33`、`:47-59`：

```ts
export interface AcceptanceCriterion extends JsonObject {
  id: string;
  description: string;
  validation_argv: string[];
  validation_timeout_seconds: number;
  validation_files: {path: string; sha256: string}[];
  oracle?: AcceptanceOracle;
}
export interface AcceptanceResult extends JsonObject {
  criterion_id: string;
  passed: boolean;
  exit_code: number | null;
}
export interface AcceptanceVerification extends JsonObject {
  operation_id: string;
  contract_revision: number;
  contract_digest: string;
  work_digest: string;
  todo_id: string | null;
  results: AcceptanceResult[];
}
```

绑定关系：`AcceptanceBinding = {todo_id, todo_semantic_digest, revision, criterion_ids[], confirmed_by: "owner"}`
（`:40-46`）——**验收条款必须挂在具体工作项上，且绑定由 owner 确认**。

### 3.5 Run / Turn

LoopX 没有独立的 "Run" 实体，执行的最小单位是 **Turn**：

- 事务 7 阶段：`host_execute → typed_result → validation → durable_writeback → quota_spend →
  scheduler_apply → scheduler_ack`。出处：`loopx/control_plane/turn_transaction_contract.json:3-13`。
- Journal 状态：`in_progress / scheduler_action_required / committed / stopped / failed`，且有强约束迁移校验
  （committed 必须走完 7 个 phase，stopped 必须停在第 3 个，等等）。
  出处：`loopx/control_plane/turn_driver/turn_journal.ts:155-185`。
- Turn 结果 / 路由 / 处置三组枚举（12 / 8 / 8 种）。
  出处：`loopx/control_plane/turn_driver/turn_contract_generated.ts:5-41`。
- 幂等键：`turn_key`（lineage/host/mode/`turn_instance_id` 的 canonical hash）与结算
  `effect_id = goal:agent:todo:turn_instance_id`。
  出处：`loopx/control_plane/turn_driver/transaction.py:140-157`、`loopx/control_plane/effect_program.ts:531`、`:569`。
- Run 产物布局：每次 run 一对 `<stem>.json` + `<stem>.md`，共享 `runs/index.jsonl`（O_APPEND 追加）。
  出处：`loopx/control_plane/runtime/runtime_projection_writer.py:62-63`、`:82-92`、`loopx/history.py:369-397`。

### 3.6 Evidence / Session / Lease / Decision / Artifact

- **Evidence**：事件日志 `loopx_rollout_event_v0`，25 种事件 kind（`validation` / `research_evidence` /
  `todo_complete` / `pr_merge` / `quota_spend` / `failure_attribution` …），字段含
  `goal_id, event_kind, recorded_at, agent_id, todo_id, lane, artifact_refs[], source_refs[]`。
  出处：`loopx/rollout_event_log.py:14-45`、`:302-395`。
  Agent 侧证据账本：`loopx/control_plane/runtime/agent_evidence_history.py:13-15`。
- **Session**：OAR 会话表 `oar_sessions(session_key PK, runtime_id, native_session_id, cwd, permission_mode,
  model, effort, status CHECK IN('open','closed'), opened_at_ms, …)` + `oar_records(...)`。
  出处：`loopx/control_plane/oar/session_sqlite_store.ts:93-119`。
- **Lease**：`LeaseRecord{schema_version, goal_id, todo_id, owner, idempotency_key, write_scopes,
  write_repository, acquire_ttl_seconds, version, lease_epoch, status, acquired_at, expires_at}`，
  默认 TTL 3 小时，状态 `active / released`。出处：`loopx/control_plane/work_items/task_lease_record.ts:5`、
  `:12-27`、`loopx/control_plane/coordination/task_lease_state.ts:20`。
- **Decision**：Todo 级决策域 `decision_scope_v0`，`outcome ∈ {approve, reject, cancel}`。
  出处：`loopx/control_plane/todos/contract.py:120-137`。
- **Artifact**：**没有独立的 Artifact 实体**——Artifact 是投影 + 引用
  （`loopx/control_plane/goals/artifact_lifecycle.py:1-20` 明确写 "Milestones and lifecycle phases are
  projections, never stored fields"）。独立 Artifact 表：查不到。

## 4. 运行时适配

### 4.1 支持的宿主

`loopx/control_plane/turn_driver/driver.py:47`：

```python
SUPPORTED_HOSTS = {"codex-cli", "codex-app-server", "claude-code", "dsh", "oar", "generic-cli"}
```

执行模式：`isolated-headless` / `interactive-visible`（`driver.py:48`）。

### 4.2 各宿主的接法

| 宿主 | 接法 | 出处 |
| --- | --- | --- |
| Codex CLI | 拼 `codex exec --skip-git-repo-check -C <project> --json`，续跑插 `resume <session_id>`，可加 `--output-schema` / `--output-last-message` / `--model` / `-c model_reasoning_effort=…`；stdout 是 JSONL 事件流，session id 取 `thread.started` 的 `thread_id`；失败靠 stderr 文本匹配映射到 failure kind | `loopx/control_plane/turn_driver/codex_cli.py:889-972`、`:168-193`、`:140-150`、`:196-250` |
| Claude Code | 附着会话走原生 `/loop`，LoopX 只生成提示并门控；无头必须用 `generic-cli` + 自带适配器 | `docs/reference/protocols/loopx-turn-v0.md:274-279`、`loopx/host_loop_activation.py:184-188`、`:541` |
| DeepSeek Harness | `python -m loopx.hosts.dsh`：stdin 读请求、stdout 输出单个 JSON；env `DSH_HOME` / `DSH_MAX_TOKENS` / `DSH_PERMISSION_MODE`，注入 `LOOPX_TURN_KEY` / `GOAL_ID` / `AGENT_ID` / `TODO_ID` / `WORKSPACE` | `loopx/hosts/dsh/turn_host_adapter.py:1-7`、`:149-157`、`:517-524`、`:640-692` |
| 自定义运行时 | `--host-adapter-command-json` 给 argv 数组；stdin 收完整请求 JSON，stdout 必须是单个 JSON 对象 | `loopx/cli_commands/turn_registration.py:218-233`、`loopx/control_plane/turn_driver/host_process_transport.py:563-577`、`:580-659` |

### 4.3 退出码语义

- 自定义宿主适配器：退出码非 0 → `host command returned non-zero`；stdout 超限 → `output_limit`；
  stdout 不是单个 JSON → 失败。出处：`loopx/control_plane/turn_driver/host_process_transport.py:620-658`。
- DSH 适配器自身：请求非法 exit 2、执行失败 exit 1、成功 0。出处：`loopx/hosts/dsh/turn_host_adapter.py:662-692`。
- `loopx turn` CLI 统一 `0 if payload.ok else 1`；前置拒绝（interval_wait 等）也返回 1。
  出处：`loopx/cli_commands/turn.py:833`、`:510`、`:559`。

### 4.4 环境变量

`LOOPX_REGISTRY`（`loopx/paths.py:152`）、`LOOPX_RUNTIME_ROOT`、`LOOPX_TURN_*`（`codex_cli.py:475-480`）、
`CODEX_HOME`（`codex_cli.py:1499`）。

## 5. 调度与可靠性

| 维度 | 实现 | 出处 |
| --- | --- | --- |
| 心跳 | 一次唤醒。Codex App 侧由宿主 automation（RRULE）承载，LoopX 只产出提示与 hint | `docs/reference/protocols/loopx-goal-command-v0.md:24-32`、`loopx/control_plane/scheduler/hint.ts:195` |
| 节奏 | hint 的 `cadence_class` 决定间隔（分钟）：`active_work` 3–10、`human_gate` 30–120、`quiet_wait` 30–120、`unchanged_wait` 60–240、`monitor_wait` 15–60、`agent_scope_wait` 10–60、`control_plane_repair` 3–10；退避倍数 2 | `loopx/control_plane/scheduler/hint.ts:330-402`、`:135`、`:166` |
| tick 循环 | `scripts/external_scheduler_worker.py`：每 tick 跑 `loopx quota should-run --scheduler-observation`；是否唤醒取 `interaction_contract.agent_channel.must_attempt`；连续 unchanged 达上限且 `after_limit=stop_tick_loop` 时做一次 final 复检再停 | `scripts/external_scheduler_worker.py:884-907`、`:142-152`、`:714-722`、`:1304-1354` |
| 单飞 | worker 用文件锁做单消费者互斥，抢不到返回 `worker_already_running`（exit 2）；turn 层另有 lane fence，同 lane 第二个 turn 被 typed 拒绝 `TURN_LANE_IN_FLIGHT` | `scripts/external_scheduler_worker.py:947-955`、`loopx/control_plane/turn_driver/lane_fence.py:1-13`、`:35-38` |
| 并发上限 | LoopX 自己只做 lane 单飞；Codex 子线程上限取宿主配置 `max_concurrent_threads_per_session`，只升不降 | `loopx/capabilities/multi_subagent/codex_host_capacity.py:1-6`、`:25-30` |
| 重试 | host failure 11 类；可重试类退避阶梯：`executor_timeout[2,5]`、`provider_capacity[3,30]`、`provider_overloaded[3,30]`、`rate_limited[3,60]`、`transport_lost[3,10]`，退避 `min(base*2^(attempt-1), 300s)` | `loopx/control_plane/turn_driver/host_failure.py:16-30`、`loopx/control_plane/turn_driver/host_failure.ts:11-24` |
| 超时 | `turn run-once` 默认无单轮墙钟上限，`--timeout-seconds` 显式选择；worker `--wake-timeout-seconds` 默认 None；validator 默认 30s | `loopx/cli_commands/turn_registration.py:348-349`、`:260-265`、`scripts/external_scheduler_worker.py:1431-1436` |
| 幂等 | `turn_key` canonical hash；结算 `effect_id = goal:agent:todo:turn_instance_id`；写回顺序固定 validation → durable_writeback → quota_spend → terminal_closeout | `loopx/control_plane/turn_driver/transaction.py:140-157`、`:159-195`；`loopx/control_plane/effect_program.ts:531`、`:569` |
| 失败恢复 | `--resume-turn-key` / `--resume-turn-instance-id` 复用原 journal 不新建 TurnEnvelope；`--retry-failed-turn` 是有界重试 | `loopx/cli_commands/turn_registration.py:350-363`、`docs/reference/protocols/loopx-turn-v0.md:1549-1574` |

## 6. 验收机制：怎么判定「可验证地完成」

这是 LoopX 最值得抄的部分，也是我们这次集成的核心。分四层看。

### 6.1 criteria 由 owner 声明，不由 agent 猜

创建 Goal 时填的 **Completion criteria** 会作为「持续要求」保存下来；agent 只能补充**有来源依据**的缺失要求，
不能从自由文本目标里凭空发明要求；没有选定 Agent 时直接拒绝创建。

出处：`docs/reference/goal-acceptance-observations.md` "Default supporting outcomes" 一节
（原文："Criteria without a selected Agent are refused before creation; an objective alone is not parsed into
invented requirements."）。

### 6.2 验证由外部命令跑，不由 agent 自述

`loopx/control_plane/goals/acceptance.py:1-6` 的模块说明写得很直接：

> TypeScript owns revisions, work bindings, admission and CAS. Python resolves the registered Goal and executes
> only validation commands read from that owner. **No caller-supplied pass/fail result is accepted by the public CLI.**

每条 criterion 带 `validation_argv`（要执行的命令）、`validation_timeout_seconds`、
`validation_files`（被检查文件的 sha256 钉住）、可选 `oracle`。验证结果只记 `{criterion_id, passed, exit_code}`。

出处：`loopx/control_plane/goals/acceptance_contract.ts:19-33`、`:47-53`。

### 6.3 oracle：owner 钉住的独立检查器

oracle 是 `kind: "owner_pinned_oracle"`，带 `source_id` / `input_refs` / `output_refs`；
校验脚本必须是**被钉住（sha256）的仓库相对路径**，且不能是任意命令——只支持「带 '/' 的固定可执行路径」
或「Python 解释器后紧跟被钉住的脚本」。

出处：`loopx/control_plane/goals/acceptance_oracle.ts:1-4`、`:38-74`；状态机
`unverified / recorded / current / stale / failed / unavailable`（`:11`）。

### 6.4 人工确认这一档

验收观察里有 `held`（等待人确认）、`stale`（依据已过期）、`partial`（只有任务级检查通过）等状态；
owner 可以通过 `review_patch` 对具名 requirement 给出结论，但「未复核或过期的证据保持不变」——
人的复核不会抹掉旧证据。

出处：`docs/reference/goal-acceptance-observations.md:36-47`；`loopx/cli_commands/goal_acceptance.py:66-72`。

**独立的 human sign-off 实体 / 字段：查不到。** 显式署名只有 `confirmed_by: "owner"` 一处
（`loopx/control_plane/goals/acceptance_contract.ts:45`，写入方 `acceptance_authority.ts:357`）
和 Todo 级 `decision_outcome ∈ {approve, reject, cancel}`（`loopx/control_plane/todos/contract.py:122`）。
**`verifier` 字段：查不到。** 角色由 `AcceptanceVerification` + `owner_pinned_oracle` 承担。

### 6.5 完成门槛不是「Todos 都 done」

LoopX 明确写了：Todo 做完**不**等于 Goal 完成；未满足的整体要求会回到 frontier 与 replan owner。
Overview 只统计「当前覆盖范围内通过的条款」，`stale` / `held` / `partial` 仍然显示。

出处：`docs/reference/goal-acceptance-observations.md`（开头 "Goal Overview counts only currently passing criteria
within the configured scope." 一句，及 "Local Todo completion leaves unmet overall requirements with the existing
frontier/replan owner" 一句所在段落）。

## 7. 存储

### 7.1 文件布局

| 路径 | 内容 | 出处 |
| --- | --- | --- |
| `~/.loopx/` | 默认 runtime root（全局） | `loopx/paths.py:17` |
| `~/.codex/loopx/` | 旧 runtime root（legacy） | `loopx/paths.py:18` |
| `<project>/.loopx/registry.json` | 项目级目标登记表 | `loopx/paths.py:19` |
| `<project>/.loopx/goals/<goal_id>/ACTIVE_GOAL_STATE.md` | 单个目标的活动状态 | `loopx/paths.py:20`、`:85-90` |
| `~/.loopx/registry.global.json` | 全局登记表（多项目看板用） | `loopx/paths.py:23`、`docs/status-data-contract.md:23-27` |
| `<runtime>/goals/<id>/runs/*.json\|.md\|index.jsonl` | run 产物与索引 | `loopx/control_plane/runtime/runtime_projection_writer.py:62-63` |
| `<runtime>/goals/<id>/rollout-event-log.jsonl` | 事件日志 | `loopx/rollout_event_log.py:16`、`:286-298` |
| `<runtime>/authority/sqlite-v0/authority-<sha256(goal_id)>.sqlite` | 每个 goal 一个 SQLite 权威库 | `loopx/control_plane/coordination/sqlite_authority_store.ts:153-156`、`local_authority_provider.ts:87-90` |
| `<runtime>/authority/file-v0` | File authority provider 目录 | `loopx/control_plane/coordination/local_authority_provider.ts:89` |

### 7.2 两个 authority provider

`AuthorityStoreProviderKind = "file" | "nokv" | "postgresql" | "sqlite"`
（`loopx/control_plane/coordination/authority_store.ts:21`）。

每个 provider 有成熟度标签：`file` 是 `stage1_implemented`，`nokv` 是 `stage2a_candidate`，
`sqlite` 与 `postgresql` 是 `stage2b_candidate`（`authority_store.ts:42-99`；sqlite profile 在 `:43`，file profile 在 `:52`）。
文档明确：**File 仍是 canonical-provider fallback**，SQLite 只是 opt-in 的本地候选。
出处：`docs/reference/sqlite-authority-store.md:1-9`。

### 7.3 SQLite 表结构

`loopx/control_plane/coordination/sqlite_authority_store.ts:68-99`：

```sql
CREATE TABLE metadata (
  singleton INTEGER PRIMARY KEY CHECK(singleton = 1),
  schema_version TEXT NOT NULL, goal_id TEXT NOT NULL, store_identity TEXT NOT NULL
);
CREATE TABLE commits (
  cursor INTEGER PRIMARY KEY CHECK(cursor > 0),
  operation_id TEXT NOT NULL UNIQUE,
  commit_digest TEXT NOT NULL CHECK(length(commit_digest) = 64),
  state_digest TEXT NOT NULL CHECK(length(state_digest) = 64),
  parent_state_digest TEXT CHECK(parent_state_digest IS NULL OR length(parent_state_digest) = 64),
  delta TEXT NOT NULL, events TEXT NOT NULL, receipts TEXT NOT NULL
);
CREATE INDEX commits_cursor ON commits(cursor);
CREATE TABLE checkpoints (
  cursor INTEGER PRIMARY KEY CHECK(cursor > 0),
  projection TEXT NOT NULL,
  projection_digest TEXT NOT NULL CHECK(length(projection_digest) = 64)
);
CREATE TABLE head (
  singleton INTEGER PRIMARY KEY CHECK(singleton = 1),
  cursor INTEGER NOT NULL REFERENCES commits(cursor),
  projection TEXT NOT NULL,
  state_digest TEXT NOT NULL CHECK(length(state_digest) = 64)
);
PRAGMA user_version = 2;
```

schema 常量：`SQLITE_AUTHORITY_STORE_SCHEMA = "loopx_sqlite_authority_store_v2"`（`:35`）。
另有 OAR 会话库 `oar_sessions` / `oar_records`（`loopx/control_plane/oar/session_sqlite_store.ts:93-119`，
`PRAGMA user_version` 迁移 1→3 在 `:218-250`）。

### 7.4 迁移方式

- 核心模型**没有**统一 `migrations/` 目录，采用**按模块的 `*_migration.ts` / `*_migration.py`**：
  `coordination/sqlite_authority_migration.ts`（v1→v2）、`file_authority_migration.ts`、
  `local_authority_migration.ts`、`handoff_mode_migration.ts`、`handoff_policy_migration.ts`、
  `runtime/local_state_migration.py`、`goals/activation_migration.ts`。
- 唯一的 SQL 迁移目录是遥测旁路 `apps/usage-collector/migrations/0001..0005*.sql`（Cloudflare D1，不是核心模型）。
- 2.0 明确**不**自动转换已有目标：安装不会静默迁移既有状态，迁移要看 `docs/product/releases/v2.0.0.md`。
  出处：README "2.0 background and migration" 一节。

## 8. CLI 与界面

### 8.1 命令清单（节选，按用途分组）

入口：`loopx = loopx.entrypoint:main`（`pyproject.toml:73`）。命令实现分布在 `loopx/cli_commands/`（约 172 个模块），
权威清单由 `loopx/help_surface.py` 生成。

| 用途 | 命令 |
| --- | --- |
| 启动一个目标 | `/loopx <goal>`、`start-goal`、`agent-onboard`、`bootstrap`、`connect` |
| 看状态 | `status`、`diagnose`、`review-packet`、`history`、`dash`、`dashboard` |
| 目标与验收 | `goal-acceptance`、`goal-lifecycle`、`goal-channel`、`configure-goal`、`goal-direction` |
| 工作项 | `todo`、`handoff`、`task-lease`、`handoff-mode` |
| 执行 | `turn`（plan / run-once）、`host-mode-plan`、`quota should-run` |
| 能力 | `capability`、`issue-fix`、`explore`、`periodic-report`、`change-quality`、`benchmark`、`deepresearch` |
| 装机 / 运维 | `doctor`、`preset`、`ready-score`、`workflow-skills`、`slash-commands`、`upgrade-plan`、`update` |

出处：`loopx/help_surface.py:26-362`（分组与代表命令）、`loopx/cli_runtime.py:489-671`（注册点）。

### 8.2 界面形态

**没有自研 TUI**——代码里的 "TUI" 只指宿主 Codex CLI 的 TUI（`loopx/help_surface.py:167`、`:227`）。
LoopX 的界面全是 Web / Desktop：

| 界面 | 技术栈 | 出处 |
| --- | --- | --- |
| Workbench（现役主界面） | React 18 + Vite + xterm + node-pty daemon | `apps/workbench/package.json:5-6` |
| Personal Workspace Dashboard（旧，已标 Deprecated） | React 19 + Vite + TanStack Query | `apps/presentation/dashboard/README.md:3` |
| `loopx dash` 单页面板 | 无依赖 HTML 渲染器 + loopback HTTP 服务 | `loopx/cli_commands/dash.py:1-30`、`docs/product/surfaces/session-dash-panel-design.md` |
| Desktop App | Tauri 2 壳（`LoopX.app`），默认打开 Workbench | `apps/desktop/loopx-control-plane/src-tauri/Cargo.toml:1-25` |
| 官网文档站 | mkdocs，章节 Home / Getting Started / Concepts / Operations / Capabilities / Integrations / Reference / Development / Product / Showcases | `mkdocs.yaml:90-168` |

### 8.3 面板里长什么样

- Goal 顶部 vitals：状态 / 工作 / 等你决定 / Agent 用时 / 成本 / 最近活动
  （`apps/presentation/dashboard/src/.../goal-masthead.tsx:205-245`，中文文案 `i18n.tsx:3350-3376`）。
- Overview 四大块：**Direction / Needs you / Now / Results**（`docs/guides/personal-workspace-user-guide.md:503-505`）。
- 抽屉 5 模式：Decision / Todo / Run-Session / Heartbeat / Artifact
  （`apps/presentation/dashboard/design.md:434-470`）。
- `loopx dash` 面板：Header / Overview strip / Session cards / 无会话的 Goal
  （`docs/product/surfaces/session-dash-panel-design.md:95-108`）。

界面设计的一条明确取舍（值得抄）：**内部机制不渲染给操作者看**——
"LoopX's internal control machinery (decision frames, work-lane contracts, quota slot math, truth contracts,
source-warning diagnostics, lease/write-scope bookkeeping) is not rendered: it is noise to an operator and belongs
to the control plane, not the watch surface."
出处：`docs/product/surfaces/session-dash-panel-design.md:14-19`。

### 8.4 「目标 → 可验证结果 → 证据」的界面闭环

Personal Workspace 的 Goal 概览里有完整一条：

1. **目标声明**：`goal-overview.tsx:86`（`data-testid="goal-declared-objective"`）。
2. **验收条件**：每条 requirement 状态 `failed / held / stale / partial / unverified / accepted`
   （`goal-outcome-requirements.tsx:10-25`）。
3. **独立检查证据**：`GoalOracleEvidence` 显示 checker、来源摘要、输入 / 输出文件的 sha256
   （`goal-oracle-evidence.tsx:4-22`）。
4. **衡量标尺读回**：`WorkYardstickReadback` 列目标 / 适用范围 / 成果指标 / 代理指标 / 成本边界 / 验收来源 / 任务
   （`work-yardstick-readback.tsx:5-30`）。
5. **导出交付快照**：含证据引用与验收观察（`docs/guides/personal-workspace-user-guide.md:546`）；
   配置入口是 CLI `loopx goal-acceptance inspect/configure/verify/disable`（同文件 `:550-556`）。

CLI 侧的轻量版是 `loopx status`（目标 / 闸门 / 下一步）与 `loopx diagnose`（证据包）
（`loopx/help_surface.py:81`、`:102`）。

## 9. 部署形态

| 规模 | 形态 | 出处 |
| --- | --- | --- |
| 单人本地 | `pip install loopx`，零外部设施；本地 SQLite 或 File authority；重启与压缩后状态不丢 | README "Solo local to team & organizational scale" 表格 |
| 团队 | peer worker 共享 Goal，Desktop Workspace / GitHub / Lark 三路投影；本地 File/SQLite 仍是权威 | 同上 |
| 组织级 | 服务端 PostgreSQL authority、分布式协调、多租户治理（RBAC / SSO / 配额 / 签名审计）**不在**本仓库，属于 `loopx-project/loopx-cloud` | 同上 + `docs/project/licensing.md` |

LoopX 自己是 **local-first**（`docs/public-private-boundary.md`）；基础用量统计默认开，可
`loopx usage-ping disable` 或 `LOOPX_USAGE_PING=0` 关掉（README "First-Run Feedback" 一节）。

## 10. 对我们的结论（提炼）

1. LoopX 的真正资产不是「能跑 agent」，而是**验收合同**：criterion（描述 + 验证命令 + 被钉住的文件）
   → verification（`passed` + `exit_code`）→ oracle（owner 钉住的独立检查器）→ 人工闸门。
2. 它明确拒绝「agent 自报完成」：公网 CLI **不接受调用方给的 pass/fail**。
3. 它明确区分「Todo 都做完」和「目标达成」，以及「未验证 / 依据过期 / 等人确认 / 只有任务级检查」这些中间态。
4. 它的界面取舍很成熟：**只渲染信号，不渲染控制面机制**。
5. 它的重资产部分（turn 协议、心跳、配额、租约、多机、IM 投影）对我们是纯负担，一个都不该抄。

## 11. 查不到 / 未核实项

- `packages/hosts/`、`packages/cli_commands/`、`loopx/public_entry/` 在当前 clone 里**不存在**；
  实现落在 `loopx/hosts/`、`loopx/cli_commands/`、`loopx/control_plane/`。
- Goal 的强制状态机（枚举校验 / 迁移函数）：**查不到**，生命周期只有投影。
- 独立的 Artifact 实体、显式 `verifier` 字段、独立的 human sign-off 字段：**查不到**。
- `packages/dsh-loopx-plugin/` 内部实现未逐文件核实。
- `benchmark/runtime/scheduler.py` 的具体节奏未核实。
- Workbench 看板内 LoopX 投影卡片的字段未逐字段展开（只确认 `title` / `summary` / `todos`，
  `apps/workbench/packages/ext-loopx/src/projection.mjs:3-25`）。
- GitHub issue / PR 文本未逐条拉取；设计意图只读了仓库内的 `docs/architecture/rfcs/**`（含 ledger 目录）。
