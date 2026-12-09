# LoopForge 调研：项目 + 需求清单

调研对象：https://github.com/Tencent/LoopForge （Tencent，MIT）
调研时间：2026-12-09
调研方式：`git clone --depth 1` 拉全量源码通读（`internal/domain`、`web/app`、`local/`），
不依赖二手转述。下面的事实都标了出处（仓库内的文件路径）。

## 0. 一句话

LoopForge 是**自建的服务端工作台**：项目是需求的容器，需求（Issue）挂着一个可复用的
交付流程（LOOP），需求被派成任务、跑成运行记录，流程里有人工审批关口，最终产出 PR/MR。
它把「需求」当成整个流水线的**唯一源头**，从需求能一路追到成本、工时和交付结果。

## 1. 新建项目

### 1.1 项目是什么

项目是需求的容器，同时绑定了默认流程和代码仓库。字段（`internal/domain/project.go`）：

| 字段 | 含义 |
| --- | --- |
| `id` / `key` | 项目标识，`key` 由名称自动生成（同名会加后缀） |
| `name` / `description` / `color` | 名称、一句话说明、颜色标签 |
| `workflowId` | 默认 LOOP：新建项目时选的交付流程 |
| `sopPlaybooks` | 命名好的需求组合（如「完整需求」「仅后端」），需求挑一个用 |
| `defaultRepositoryId` | 默认代码仓库 |
| `ownerId` / `members` | 负责人和成员，成员有 maintainer/member/viewer 三种角色 |
| `runEval` / `sopDetection` / `evolutionBudget` | 运行评测、流程自动识别、演进预算 |
| `createdAt` / `updatedAt` / `archivedAt` | 删除是**软删**：`archivedAt` 标记后从列表隐藏，但需求、运行、设置都留着，ID 也不再释放 |

### 1.2 怎么创建

新建项目是一个**分步向导**（`web/app/project-wizard.js`）：

```
基本信息 → 代码仓库 → 项目成员 → TAPD 集成（可选） → 完成
```

- 第 1 步填名称、默认 LOOP，**此时就真的建了项目**；后面几步是继续编辑同一个项目，每步都能跳过。
- 项目名冲突时重新生成标识（`generateProjectIdentity` + `project_id_conflict` 重试）。
- 仓库步骤接受 Git HTTP(S) 链接或 SSH 地址，校验重复绑定，可设为默认仓库。
- 有未保存改动时关闭向导会二次确认。

### 1.3 我们的判断

向导这五步对 Musey 是**过重的**：项目在 Musey 这里就是「一个本地目录 + 名字 + 一句描述」，
没有成员、没有角色权限、没有 TAPD、没有默认 LOOP。抄「分步」不抄「步数」。

## 2. 项目里的需求清单

### 2.1 需求的数据结构

需求内部叫 `Issue`，`kind` 字段区分 `requirement`（平台建的）还是 `issue`（外部同步的）
（`internal/domain/issue.go`）。字段比我们的需求条目多得多，核心的几组：

| 组 | 字段 |
| --- | --- |
| 身份 | `id` `projectId` `number` `title` `description` `kind` `source`（local/gongfeng/tapd） |
| 状态 | `status` `priority` `assigneeType`(member/agent) `assigneeId` `assigneeUserId` |
| 流程 | `workflowId` `sopBindings` `sopMode` `parentId` `dependsOn` `autoDispatch` |
| 代码 | `repositoryId` `repositoryIds` `baseBranch` `repositoryBranches` |
| 执行 | `latestTaskId` `automationState` `executionRunnerId` `conversationSessionID` |
| 交付 | `deliveryState` `deliveryMrUrl` `deliveryMrs` `deliveryUpdatedAt` |
| 留痕 | `createdAt` `updatedAt` `completedAt` `operations`（操作审计：create/edit/close/reopen/dispatch） |

状态机是 8 档（`web/app/issue-model.js`）：

```
backlog → todo → in_progress → in_review → done → closed
                     ↘ blocked / cancelled
```

### 2.2 需求的「快照」：这才是 LoopForge 真正的需求清单

`internal/domain/requirement.go` 定义了 `RequirementSnapshot`，一个需求在界面上的呈现是：

```go
type RequirementSnapshot struct {
    Issue   Issue              // 需求本体
    Overall RequirementOverall // 汇总：跑了多少次、失败几次、成功/进行中的泳道数、token、成本、耗时
    Lanes   []RequirementLane  // 泳道：每条泳道 = 需求链条上的一步（一个 LOOP）
    Stages  []RequirementStage // 环节：当前环节的 key/label/status/hint
    Conversation *RequirementConversation // 没有 LOOP、只在对话里改代码的需求
}
```

一条泳道（`RequirementLane`）带着自己的 `workflowId`、`status`、`started`、`runCount`、
`failedRuns`、`tokens`、`costUsd`、`assigneeUserId`、`order`、`dependsOn`、`handoff`、`stages`。
界面上每个需求的「进度」就是这一排泳道 + 环节标签。

泳道状态的中文（`web/app/issue-model.js`）：

```
未开始 · 进行中 · 待确认 · 需要介入 · 已完成 · 已闭环
```

### 2.3 怎么写

需求有两个入口：

1. **弹窗建单**（`web/app/composer.js` 的 `openRequirementWizard`）：标题 + 描述 + 附件 +
   目标（平台/TAPD）+ 选 LOOP。标题会从描述第一行自动取（`collectRequirementDraft`）。
2. **对话里建单**（`createIssueFromChat`）：在对话里说清需求，Main Bot 澄清后落成需求，
   `kind=requirement`、`source=local`、`clarification` 里存澄清结论。

### 2.4 流转

需求 → 任务 → 运行 → 节点 → 交付：

```go
// internal/domain/task.go
type Task struct {
    IssueID, AgentID, WorkflowID, RunID string
    Status string // queued, dispatched, running, completed, failed, cancelled
    DispatchMode string // primary, scheduled, rerun
    TriggerOrigin string // manual, timer, manual_run
}
```

LOOP（workflow）的节点类型（`internal/domain/workflow.go`）：

```
agent | script | approval | sop（子流程）
```

人工关口（approval）拦住流程，等人批；人可以把流程**打回**指定环节返工，也可以从任意节点重试或重跑。

### 2.5 列表与详情交互

- **两种视图**：表格（table）和看板（kanban），`state.issueView` 切换，选择记在 localStorage。
- **表格列**：编号 / 标题 / 来源 / 责任人 / 仓库 / 优先级 / 关联 LOOP / 需求状态 / 当前环节 / 进度 / 操作。
- **过滤**：项目、来源、状态、责任人、运行类型，再叠一个关键词搜索（`issueMatchesQuery`）。
- **空状态**：给出解释 + 一个动作按钮（`bindIssueEmptyAction`），不是干巴巴一句「暂无数据」。
- **详情**：抽屉（`issue-drawer.js`），分 tab：概览 / 活动 / 流程。
- **批量**：勾选 + 批量删除。

## 3. 流程线（LOOP）是怎么串的

LoopForge 的交付流程是可复用的 **LOOP**：`agent + script + 人工关口` 组成的一条链，
跑在 Docker 沙箱里，一次运行有独立沙箱。完整链路：

```
需求（Issue）
  → 需求澄清（AI 提问，人确认；或直接建单）
  → 绑定 LOOP 链（issue.sopBindings / 项目默认 playbook）
  → 每条泳道 = 一个 LOOP 节点 → 派成 Task → 跑成 Run
  → Run 里的节点：agent 干活 / script 跑检查 / approval 等人批
  → 人工关口：放行 / 打回返工 / 任意节点重试重跑
  → 交付：分支 + PR/MR → 合并 → 需求置为 done/closed
```

`local/` 版（LoopForge Local，已宣布计划下线）把同一套链路降级成本地文件：

```text
01-requirement/   已确认的目标、范围与验收标准
02-design/        技术方案与执行计划
03-code/          代码变更与独立审查报告
04-e2e/           测试结果
05-knowledge/     可复用的项目知识
workflow-summary.md
```

阶段规则：小改动走「理解 → 实现 → 自检 → 交付」；中大型走
「澄清并确认 → 设计 → 实现 → 独立审查 → 测试 → 交付」
（`docs/local/usage.zh-CN.md`、`local/skills/devflow/rules/stages/`）。

值得注意的两点：

- **角色分离**：方案、实现、评审、测试各有独立提示词和执行器，避免自己审自己。
- **人在回路之上**：流程里有 approval 节点，人不批就不往下走。

## 4. 结论：抄哪几步，不抄哪几步

### 抄

| 抄什么 | 为什么 | 抄到哪 |
| --- | --- | --- |
| 「项目 = 需求的容器」这层结构 | 一堆需求散着没有归属；挂在项目下才有一句说明、路径和上下文 | `mods/projects/` 的项目列表 + 项目详情 |
| 一条需求有标题/描述/状态/时间 | 最小可用集，多了就是造轮子 | 需求条目字段 |
| 状态三档（待办 / 进行中 / 完成） | LoopForge 的 8 档要配合它的审批、交付语义；我们要的只是「人写的工作清单」，3 档够用 | 需求状态 |
| 空状态给一个动作按钮 | 纯「暂无数据」没人会点 | 新建项目 / 新建需求的空状态 |
| 列表 + 过滤 + 搜索 + 详情 | 需求一多就没法找 | 状态过滤段 + 关键词搜索框 |
| 删除用软删（归档） | 误删项目会连带丢一堆需求 | 归档而不是直接抹掉 |
| 需求能落到「交付」这一步 | 清单不落地就是空写 | 「插入终端」把手写需求变成给 agent 的活 |

### 不抄

| 不抄什么 | 为什么 |
| --- | --- |
| LOOP 流程引擎、泳道、节点、运行记录、成本统计 | 我们有 Codex 做执行，`mods/todo` 已经把 agent 的计划接进来了；再造一套编排就是造第二套 agent 任务系统 |
| 需求绑仓库 / 分支 / PR / MR 交付 | Musey 的交付走终端里的 git 和 worktree，不需要在面板里做 MR 管理 |
| 8 档状态机（backlog/in_review/blocked/…） | 那是流程引擎的状态，不是人写清单的状态；3 档已经覆盖「还没做/正在做/做完了」 |
| 成员、角色、权限、TAPD 集成、评测策略 | 单机单人用不着 |
| 分步新建向导 | 三个字段（名字/目录/描述）不值当一个向导 |
| AI 澄清建单 | 澄清是 agent 的活（对话里做），面板只负责「人写的条目」 |
| 看板视图 | 一屏放不下时表格更好用；先跑通列表，真需要再加 |

### 我们和 LoopForge 最关键的一条分界

LoopForge 的需求**直接驱动执行**：需求 → 任务 → 运行 → 审批。
我们的需求清单**不驱动执行**：它是人写给人和 agent 看的清单，改它不会自动派活、
不会回灌给 agent。唯一的出口是「插入终端」——把这条需求的文字贴进对话框，
由人自己决定怎么派。

这和面板里的另一个块（`mods/todo` 的「待办」）必须一眼分清：

| | 待办（`mods/todo`） | 需求清单（`mods/projects`） |
| --- | --- | --- |
| 谁写的 | Codex 写给自己的执行计划 | 人手写 |
| 数据来源 | 读 rollout 日志里的 `update_plan` | 本地 JSON |
| 改了会怎样 | 回灌给 agent（`hc send`），agent 改写计划 | 不回灌，谁也不通知 |
| 面板标题 | 待办 | 需求清单 |

## 5. 对我们的实现约束

- 纯前端 + 本地 JSON，不引依赖、不连数据库、不发网络请求。
- 项目数据放 `~/.config/herdr-app/data/projects/`，一个项目一个 JSON 文件。
- 每条需求：标题（必填）、描述（可空）、状态（待办/进行中/完成）、创建时间、更新时间。
- 面板里要能增、删、改、勾完成、上下移动排序，顶部有状态过滤 + 关键词搜索。
- 出口只有一个：「插入终端」，把需求文字贴进焦点终端。
