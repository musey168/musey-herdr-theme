# 外部工作台能力盘点与取舍

> 参考对象：JetBrains ThinkRail（外部开源项目，仅作交互与信息架构参考）。
> 本文件只做能力盘点与取舍判断，不引用其代码、文案或素材。本项目最终产出全部自研。

## 一、参考对象是什么

一个把编码 agent 装进 IDE 壳里的工作台：**Electrobun 桌面壳 + 浏览器 UI + 独立引擎宿主**三层分离，
宿主在进程内跑 agent，会话状态、持久化、扩展注册全在宿主；UI 只通过一份版本化的协议访问宿主，
因此 UI 可以独立发版，也能被手机经 Tailscale 连上。

它铺开的能力面很大，但真正值得看的是**信息架构**：左、中、右三栏各放什么，
以及"工作区（worktree）"这个概念怎么被组织起来。

## 二、它的界面怎么摆

| 区域 | 摆了什么 | 效果 |
| --- | --- | --- |
| 左栏 | Projects 面板：项目 → 隔离工作区（每个 git worktree）列表；每个工作区带分支名、与远端的关系、PR 状态；完成或休眠的工作区收进「Settled」区 | 一眼看清"我在哪些分支上干活、哪些还没合并" |
| 顶栏 | 当前分支与 `origin` 的关系、PR 状态；可直接 push / 开 PR / merge / 重开 / 删远端分支 | 分支操作不用回终端 |
| 中间 | 会话对话 + 每一步工具调用；旁边是改动 diff | 对话与改动并排，评审有上下文 |
| 右栏 | Specs 树（`SPEC.md` 图谱）+ Changes 列表；再下面是评审注释块和 TODO 列表块 | 意图、改动、评审、计划四件套同屏 |
| 浮层 | 命令面板（搜会话、工作区、文件、spec、命令，带预览） | 一个入口找全 |

## 三、几个关键交互

1. **工作区隔离**：从任一 git 仓库开项目，再从项目里开 worktree 工作区，各自带分支和工作目录，
   agent 互不干扰；干完挑要留的合并，其余删掉。已完成/休眠的进「Settled」区，一周没动也自动收纳，
   但只有干净且已推送的才会被清理。
2. **评审**：在 diff 里选若干行 → 点评论图标 → 写评审意见 → 送回 agent。
   评审块在右栏常驻，按文件分组，空态会明确告诉你怎么用。
3. **TODO**：显示当前会话的计划清单（agent 自己在跑的步骤），随会话更新，空态是"打开一个会话即可查看其计划"。
4. **上下文用量**：聊天区旁边一个 Context 入口，点开能看到上下文窗口被什么填满
   （系统提示、工具、技能、AGENTS.md、消息、工具结果各占多少），还能手动压缩。
5. **PR 流程**：开 PR 后显示 CI 检查和评审结论，可标记就绪、合并、重开、删除远端分支。
6. **命令面板**：⌘K 一个框搜遍会话、工作区、文件、spec 和命令，还能直接在输入框里下指令开新工作区。
7. **Hint mode**：按 F 给当前界面上每个可点元素标一个字母，按字母直接触发。
8. **Insights**：每个工作区一栏会话分析：token 与成本、工具调用时间线、子 agent、错误恢复过程、上下文构成。
9. **Artifacts**：agent 产出的文件统一收进工作区的 `.thinkrail/context/`，对外只发布"成品"，
   中间产物留着但不占视线。
10. **Spec graph**：`SPEC.md` 图谱常驻代码旁，agent 用 `spec_*` 工具读搜维护，项目意图跨会话不丢。

## 四、我们的现状

仓库 `musey-herdr-theme` 是**在 Herdr 宿主里做主题**：布局 + mods + 模板 + 技能 + 汉化，
没有独立引擎、没有自建协议层，也没有会话历史数据库。

已有：唯一主题布局、左侧空间/智能体栏、模板面板（带搜索）、34 个角色模板、14 个常驻技能、界面汉化。
在做：左侧「项目 / 工作区」树、worktree 分支名、不弹浮窗、右侧评审块与 TODO 块。

## 五、取舍结论

### 不抄

| 能力 | 为什么不抄 |
| --- | --- |
| Electrobun 壳 + 浏览器 UI + 引擎宿主三层架构 | 我们的宿主是 Herdr，不自造运行时；这一层不是我们的问题 |
| 版本化的宿主协议（wire contract） | 同上，宿主已有自己的 IPC，我们不该在 mod 里再造一层协议 |
| Spec graph（`SPEC.md` 图谱 + `spec_*` 工具） | 要 agent 侧有对应工具链才成立，属于 agent 运行时能力，不在主题范围内 |
| Insights（会话分析、成本时间线） | 我们拿不到历史会话的结构化数据，做了也是空壳 |
| Artifacts（成品/中间产物分层） | 产物管理属于 agent 侧约定，Herdr 没有对应概念 |
| 扩展市场与扩展 SDK | 我们的扩展单位是 mod，但不需要做面向第三方的 SDK |

### 该抄（按优先级）

| 优先级 | 能力 | 落在哪 | 验收标准 |
| --- | --- | --- | --- |
| 高 | 左侧项目 → 工作区树，工作区带分支名 | `mods/wt-tree` + 主题布局左栏 | 树里能展开项目、看每个 worktree 的分支名，点开进主窗口 tab，不弹浮窗 |
| 高 | 评审块（选行 → 评论 → 送回 agent） | 右侧面板新块 | 从文件/diff 选行能发起评论，评论能回到会话；空态说明用法 |
| 高 | TODO 列表块（会话计划） | 右侧面板新块 | 打开会话能看到它的计划，空态是"打开一个会话即可查看其计划" |
| 中 | 工作区状态徽标：领先/落后 `origin`、PR 状态 | 树里每个 worktree 右侧 | 用 `git` 与 `gh` 取状态，显示在分支名旁边 |
| 中 | 「Settled」收纳区 | 树底部折叠区 | 已合并/长期未动的 worktree 折叠起来，不淹没在活跃列表 |
| 中 | 上下文用量指示 | 模板面板顶部或会话区 | 显示当前会话上下文占用比例；取不到就显示「不可用」，不装样子 |
| 中 | 命令面板增强：能搜工作区、模板、文件 | 复用 Herdr 自带搜索 + 我们的入口 | 输入关键词能同时命中工作区与模板 |
| 低 | Hint mode（元素字母提示） | 全局 | 技术成本高、收益低，暂不做 |
| 低 | 一键开 PR / merge / 删远端分支 | 树里的操作按钮 | 有 `gh` 登录态才有意义，等上面几条稳了再说 |

### 一条共识

参考对象的价值不在它的代码，而在它**把"我在哪些分支上干活、每条分支上有什么改动和评审、
agent 现在在做什么"摊在同一屏**。这正是我们要的，落地方式按 Herdr 的 mod 模型来，不照搬它的架构。

---

## 附录：源码级核实（2026-12-09 复核）

上文是基于公开介绍做的盘点，本轮按「读源码而不是猜」重核了一遍，细节见
`docs/待办与评审方案.md` 第一节。要点与更正：

| 上文的说法 | 核实结果 |
| --- | --- |
| 源码在本机 `/Users/csb/thinkrail` | **错**。那是 Musey 自己的项目目录（movo / omp-writing / sn-dsh-agent / weknora）。本机装的是打包应用 `/Applications/ThinkRail-canary.app`（`version.json` → `0.6.0-nightly.8`，channel canary），能读的是打包产物，不是源码仓库 |
| 「TODO 块 = 会话计划」 | 方向对，但模型更细：**组 = 任务，条目 = 步骤**，状态只有 `pending`/`in_progress`/`done`；条目还带 `summary`、`verification`、`artifacts`；另有排在最后的「松散条目」作为共享原材料队列 |
| 「Agent 可以自己规划增删查改 todo」 | 对，但前提是 thinkrail 的宿主**自己注入了 `todo_*` 工具**给 agent（agent 跑的是 pi）。这份能力 Codex 不给——`update_plan` 是模型侧工具，外部无法注入同名工具 |
| 「人也可以编辑」 | 对，而且是**同一份存储**（`<workspace>/.thinkrail/context/todos/<sessionId>.json`，`origin` 字段区分 agent/user）。人改完 agent 靠 `todo_list` 重读收敛，不是靠推送 |
| 「评审块：diff 里选行 → 评论 → 送回 agent」 | 对，但本机实例里评论**作者全是 agent**（评审 agent 写的），人负责触发与确认。评论用**双锚点**（行号区间 + 原文 exact/prefix/suffix）+ `contentHash`，代码漂移时标 `moved`/`outdated`；评论状态 `sent`/`resolved` |
| 评审结论与计划步骤绑定 | 对。`<sessionId>.reviews.json` 里 `items[todoId] = {state:"changes_requested", feedback, autoCycles}`；`config.json` 里 `reviewAutoFix: true` / `reviewAutoFixRounds: 3` |

可读材料的三层（都在应用包内）：

- agent 侧协议原文：`Contents/Resources/app/runtime/skills/host/todos/SKILL.md`
- 面板交互全集：`Contents/Resources/app/views/web/assets/PlanPane-DBhWjH3w.js`（i18n key）
- 宿主逻辑：`Contents/Resources/app/runtime/server-runtime.ts`（bun 打包压缩，工具名与持久化路径可查）

## 附录二：面板源码复核（2026-12-09，读打包产物）

上一节说「人也可以编辑」，本轮读前端产物后又收窄了一次。证据：
`views/web/assets/*.js` 全量 grep `todo.update` **0 命中**，
宿主 `TodoStore`（server-runtime.ts:834022-834310）也没有 move/reorder 方法。

| 事实 | 证据 |
| --- | --- |
| 人**能**：加任务（`todo.add`，写 `origin:"user"`）、删未完成项（`todo.remove`，done 与评审中的不能删）、触发评审（`todo.startReview` / `todo.reviewAll`） | server-runtime.ts:918124 / 918140 / 918150 / 918158；`removeTodo()` 限制 — :909750-909775 |
| 人**不能**：勾选、改状态、改标题、改备注、重排。状态只由 agent 的 `todo_update` 驱动 | 前端从未调用 `todo.update`；`TODO_STATUSES`/`TODO_ORIGINS` — :833852-833853 |
| 人加完任务，宿主用 `session.nudge` 立刻提示 agent 去重读 | 固定文案 `A TODO was added to the list: "<title>". Read the TODO list with todo_list …`；`nudgeSession()` — :874481-874505（agent 忙则入队 followUp，在等输入则返回 `needs_input` 不发） |
| 刷新靠 WS 推送，不轮询 | `pi.event`（`tool_execution_end` / `agent_settled`）去抖 250ms 重拉 `todo.list`；另订阅 `review.changed` — index-mMfrWVKf.js:51 |
| 评审是真回路，不是留言板 | 评审包渲染成 XML 当成一次 prompt 投进该文件的会话，agent 改完调 `resolve_comment` 结案 — `sendToFileChat()` :917694、`INSTRUCTIONS2` :903746 |

结论对我们的影响：thinkrail 的「共享计划」靠**同一份文件 + agent 每次重读 + nudge 提醒**，
不靠推送，也不靠人手工勾选。我们可以照抄这套语义（详见 `docs/待办与评审方案.md` 4.4 / 4.5）。
