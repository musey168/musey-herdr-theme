# 会话与 worktree 的信息架构调研（orca / thinkrail）

日期：2026-12-09　调研人：主管会话　范围：只看「会话（session/agent）与 git worktree 放在哪、长什么样、怎么交互」，不调研其它功能。

> **2026-12-10 更新**：本文涉及的 LoopForge（项目面板）与 LoopX（目标面板）已按用户指令先后删除，
> 本文转为历史考证档案；正文里的信息架构结论保留原文，涉及这些功能的「现状」描述已就地标注。

## 结论先行

1. **两个项目都把 worktree 放在左侧栏，并且按「项目（repo）→ worktree」两级嵌套**，会话/agent 是 worktree 内部的标签页，不在顶部另开一份列表。
2. **顶部不放「会话列表」**。Orca 顶部没有会话/工作区列表；ThinkRail 顶栏只有「当前分支相对 origin 的位置 + PR 状态」这类上下文状态，没有会话清单。
3. **我们现在不用改**：herdr 官方的 `sheet-side` 已经是「空间（内含按仓库嵌套的 worktree）+ 智能体」两层在左侧；顶部那排是官方 `sheet-tabs` 画的**当前空间的终端标签**（等于 IDE 的标签栏，不是会话列表），和 Orca/ThinkRail 的 workspace tab 是同一类东西，**保留**。
4. 我们之前自己加的「顶部会话列表」已经拆掉，保持现状。
5. 唯一需要 Musey 拍板的是：右上角那一排面板按钮（文件 / 变更 / 待办 / 模板）要不要继续留在顶部 tab 行 —— 见文末待决 A。

## 证据

### Orca

- 仓库：`stablyai/orca`（MIT，TypeScript，★168k，2026-12-09 仍在更新），官网 orca.dev，定位「Bots inside your agent IDE」。
- 文档源文件（仓库内一手资料）：
  - `docs/site/content/docs/model/worktrees.mdx`
  - `docs/site/content/docs/model/agents-sessions.mdx`
- 关键事实（出处：worktrees.mdx「Sidebar layout」一节）：
  - 「The sidebar groups worktrees by **project** by default — top-level rows are projects (one project = one git repo or a related cluster), expanded into the worktrees you're actively working on.」
  - 侧栏自带**独立于全局搜索的过滤输入框**，可按 host / project 范围过滤，还能折叠全部项目。
  - worktree 行内联显示 agent 活动状态，**未读的工作区用加粗而不是徽章**。
  - 支持置顶、拖拽排序、多选（Cmd 多选 / Shift 连选）、右键归档/休眠/删除。
  - 项目行可以是一组 repo（多仓库项目分组）。
- 会话/agent（出处：agents-sessions.mdx）：
  - agent 状态在侧栏用圆点表示：琥珀色问号 = 在等你输入；绿点 = 已完成/安静运行；红点 = 被阻塞或失败；灰点 = 空闲。
  - 侧栏有「Needs You」计数。
  - 「Agent Dashboard」（跨 worktree 的 agent 看板）**曾是实验功能，已不再对新用户提供**，官方在把它往侧栏方向收。
- 工作区与 agent 的关系：每个 worktree 有自己的分支、自己的磁盘副本、自己的 agent 终端（worktrees.mdx「The model」）。
- 顶部：README 与文档里没有「顶部会话列表」这一说；顶部承担的是窗口级操作（主题、命令面板、工作区切换）。

### ThinkRail

- 仓库：`JetBrains/thinkrail`（MIT，TypeScript，★8.5k），主题标签含 `spec-driven`，定位「agentic IDE」，底层是 `pi` agent。
- 关键事实（出处：README 首图说明 + 「Isolated workspaces」段）：
  - 「the **Projects pane beside the left tool rail** listing worktree workspaces and their **Settled shelf**」——工作区树在左侧工具栏旁边。
  - 「each with its own branch and working directory」，一个项目（repo）可以开多个 git worktree 工作区，agent 并行跑互不干扰。
  - 顶栏（topbar）显示的是**当前分支相对 origin 的位置 + PR 状态**，并从这里 push / 开 PR —— 是上下文状态，不是会话清单。
  - 一个工作区里可以开多个并发的 work session（每个 session 可选不同模型）。
  - 「Settled shelf」：PR 合并/关闭、或闲置一周后工作区被收起成「已归档」，你回去干活它又回来。
  - 右侧是 diff 与 Specs 树；中心是对话与工具步骤；左侧是工作区树。
  - 会话历史可查（Insights），但入口在左侧工具栏与命令面板里，不在顶部。

### 对照

| 维度 | Orca | ThinkRail | 我们（herdr 主题） |
| --- | --- | --- | --- |
| worktree 位置 | 左侧栏，按项目分组 | 左侧 Projects 面板 | 官方 `sheet-side` 的 spaces 区，worktree 按仓库嵌套 ✅ 已一致 |
| 会话/agent 位置 | worktree 内的 tab；侧栏有 Needs You 计数 | worktree 内的 session tab | 官方 `sheet-side` 的 agents 区 + 主窗口 tab ✅ 已一致 |
| 顶部 | 无会话列表 | 只有分支/PR 状态 | 官方 `sheet-tabs` 的终端标签（= IDE 标签栏）+ 右上角面板按钮 |
| 状态表达 | 圆点（琥珀=等你、绿=完成、红=阻塞、灰=空闲） | 注意力点 + 未读加粗 | 官方 agents 列表自带 |
| 空/归档态 | Sleeping/Archived 过滤器 | Settled shelf（收起已完成） | 官方 worktree mod 自带 |

## 明确不建议做的

- **不要自己再造一个「顶部会话列表」**：官方的 agents 区已经在左侧，我们上一版加过顶部列表，被 Musey 判为纯重复，已拆。
- **不要把官方终端标签行去掉**：它对应 Orca/ThinkRail 的 workspace tab，是「正在跑的几个终端」的可见性，删了就没法切终端；两者也都保留 tab。
- **不要把 worktree 从官方 spaces 里搬到自研面板**：官方已经能显示分支名、ahead/behind、未提交改动，重复做只会多一处要维护的状态。

## 待决（等 Musey 拍板）

- **A. 右上角那一排面板按钮（文件 / 变更 / 待办 / 模板）放哪？**
  - A1 留在顶部 tab 行右侧（现状）：最省事，和 Orca/ThinkRail 的「右侧面板入口」一致；代价是顶部多一行非终端元素。
  - A2 挪到左侧栏，做成官方 `sheet-side` 之外的我们自己的面板入口：顶部清空，最贴近「上方不放东西」；代价是要自己写侧栏扩展，耦合更深。
  - A3 保持现状但去掉「变更」（Musey 已明确要去掉「变更」），换成新功能按钮，凑成一排。
- **B. 面板按钮这一排要不要按上面的「统一图标 + 统一间距」重做？**（已派工，见 `docs/需求台账.md` E10）
