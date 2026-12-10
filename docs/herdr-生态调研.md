# Herdr 生态调研：各项目做了什么，我们抄什么

> 调研时间：2026-12-09。范围：`topic:herdr`（2834 个仓库）与 GitHub 搜 `herdr mods` 的结果，
> 每个项目读 README 原文，不看二手介绍。本文只做功能盘点与取舍判断，不引用任何项目的代码、文案或素材。
>
> **2026-12-10 更新**：本文涉及的 LoopForge（项目面板）、角色模板、LoopX（目标面板）已按用户指令先后删除，
> 本文转为历史考证档案；正文里的取舍结论保留原文，涉及这些功能的「现状」描述已就地标注。

## 一、结论先行

1. 生态已经分成两层：**Herdr app 生态**（mod 形态，做 UI 面板）和 **Herdr TUI 生态**（plugin 形态，做终端内的活）。
   两者不通用，用户装哪一层取决于他在 app 里还是在终端里干活。
2. 用户习惯「直接在终端跟 Codex CLI 对话」，所以**真正被高频使用的功能最后都落回终端**：critty 的行内评论、
   tsk 的任务板、termscope 的文件跳转、zoetrope 的会话回放，全是 TUI，不是 app 面板。
   app 侧面板做的是「看」和「切」，终端侧做的是「评」和「派」。
3. 我们的定位是 app 侧的主题 + mods + 模板。**凡是 app 侧已经做得很烂的（Git 面板、文件浏览器、标签命名），
   不重复造；凡是 app 侧还没有、终端侧已经跑通的（评审评论送回、任务派活），要抄。**
4. 最高性价比的三件事，按顺序：
   - **P0 评审回路**：在 diff 上选行写评论 → 一次性送回对应 agent。没有它，我们的「右侧评审块」是空壳。
   - **P0 上下文/配额可见**：知道 agent 还剩多少额度、上下文占了多少，才敢在这台 8G 机器上多开 agent。
   - **P1 终端入口**：`hc`/codex CLI 里一条命令完成「起 agent + 起 worktree + 记工作项」，跟 app 面板共用同一份数据。

---

## 二、生态全景清单

「我们的状态」四档：**已有**（仓库里已有或在用）、**在做**（需求台账里已派工）、**没有**（未做）、**不做**（判断不抄）。

| 项目 | 类别 | 核心功能 | 摆放位置 | 交互方式 | 我们的状态 |
| --- | --- | --- | --- | --- | --- |
| herdr-reviewr | app mod | diff 审阅面板：语法高亮、unified/split、四种 diff 范围、行与行段评论一次性发回 agent、文件浏览、worktree 切换、搜索、PR 只读视图 | 主窗口 tab（占 Changes 面板） | 选行 → 写评论 → 批量发回 | 没有 |
| herdr-annotate | app mod | 选中终端任意文字弹窗写评论发回 agent；可审阅整篇 Markdown 与 agent 回复 | 终端浮层 + 独立窗口 | 选中 → 弹窗 → 发送 | 没有 |
| herdr-sidebar | app mod | VS Code 风格侧栏：活动栏切 Explorer/Search/Source Control，AI 起草 commit message，文件预览开成编辑器标签 | 左侧栏 | 鼠标为主 | 没有 |
| herdr-mods（Better 系列） | app mod 套件 | Better Changes / Files / Sidebar / Tabs / Config；方法论见第四节 | 左侧栏 + 右侧栏 + 设置对话框 | 鼠标 + 快捷键 | 没有 |
| tremor | app modpack | 所有 agent 一屏；按机器与工作区分组的工厂地图；Claude/Codex transcript 转可读消息；Chat/Terminal 切换；每机配额条 | 独立布局 | 鼠标 | 没有 |
| herdr-mission-control | app mod 套件 | 左侧空间与 agent；工作队列（Jira/GitHub issue、PR）成 tab 并按待办/进行中/已完成分组；一键在对应仓库+机器+新 worktree 起 agent；PR 的 Review/Address comments/Fix checks 直接派任务；会话可撤销恢复 | 左侧栏 + 右侧面板 | 鼠标 | 已有（work-items 面板） |
| herdr-mods/queue | app mod | 给 agent 排下一条指令；可粘截图、拖文件；每空间独立队列；已完成下沉带勾、可撤销、草稿跨重启保留；发送必须指名 agent | 侧边面板 | 鼠标 + 拖拽 | 已有（work-items 队列分组） |
| herdr-file-viewer | app mod | git 感知的只读文件查看器，鼠标友好 + 键盘驱动 TUI：目录树 + 内容区，带 diff、渲染 | 独立窗口 | 鼠标 / 键盘 | 没有 |
| herdr-auto-title | app mod | 按 git 分支、运行进程、agent 任务自动命名标签与窗格 | 全局 | 无感 | 已有（已安装） |
| herdr-remote | 远程端 | 菜单栏 / 手机 / Telegram 监控并驱动本机 agent | 外部客户端 | 手机 / TG | 不做 |
| herdr-nvim | TUI plugin | Neovim 与 Herdr 工作区深度集成，常驻侧栏 | 终端内 | 键盘 | 不做（终端侧优先用现成 TUI） |
| awesome-herdr | 索引 | 生态项目索引目录 | 文档 | — | 已有（本文即替代） |
| **zoetrope** | TUI | 把 Claude Code / Codex 会话画成实时流程图，可回放可跟随 | 终端内 / 浏览器 | 终端 | 没有 |
| **critty** | TUI | 终端里的审阅台：diff、文档、问卷并排，行内评论或批准发回 agent | 终端内 | 终端 | 没有 |
| **tsk** | TUI | 共享任务板：人用 TUI、agent 用 CLI；ctrl+s 直接建 worktree + workspace 起 agent | 终端内 | 终端 | 没有 |
| **herdr-board** | TUI | 看板卡片即提示词，列即流水线阶段，可设人工闸门 | 终端内 | 终端 | 没有 |
| **herdr-gitview** | app mod + TUI | 接管 Changes 面板的 git 视图；diff 面板按 Enter 变成真 nvim；分支 scope diff；review notes 送进任意 agent 输入框 | 主窗口 tab / 终端 | 鼠标 / 键盘 | 没有 |
| **herdr-hunk-diff** | TUI plugin | 基于 hunk 的行内评论，自动定位到对应 worktree，批量发回负责的 agent；未发送评论自动存盘，关掉也不丢 | 终端内 | 终端 | 没有 |
| **termscope** | TUI plugin | 扫当前窗口所有窗格可见终端文本，提取真实文件与 URL，跳转打开；保留 `file:line` | 终端内弹层 | 键盘 | 没有 |
| **herdr-radar** | TUI plugin | 侧栏 agent 列表可读化：完成打勾直到你去看、提问标记直到 agent 继续、闲置分三档；按项目分组、worktree 挂成树 | 侧栏 | 鼠标 | 不做（app 已有 agents 栏） |
| **herdr-navigator** | TUI plugin | 一个模糊选择器搜全部 workspace / agent / session / remote / 目录 / action，回车自动决定 focus / create / attach / handoff | 终端内浮层 | 键盘 | 没有 |
| **herdr-bar** | TUI plugin | Cmd+K 模糊跳转 + 自动 tab 标题 + agent 图标 + 状态符号（◉需你 / ◐工作中 / ●完成 / ✓空闲）+ 实时预览 + 关标签 | 终端内浮层 | 键盘 | 部分（auto-title 已装） |
| **herdr-agent-usage** | TUI plugin | 按 Space 分组显示模型、上下文占用、订阅配额余量 | 侧栏 | 鼠标 | 没有 |
| **herdr-powertools** | app mod 套件 | agent 用量、Spaces 侧栏、git panel/diff、文件编辑器、项目搜索、go-to-file、quick actions 一把梭 | 多面板 | 鼠标 | 没有 |
| **sheprd / ovis / collie** | 客户端 | Rust/GPUI 原生客户端、手机与浏览器远程看 agent | 外部 App | 手机 / 浏览器 | 不做 |
| **herdr-spreader** | 配置 | 用一个 YAML 拉起整幅工作区：标签、窗格、命令 | 配置 | — | 没有（可选） |
| **dori-superagent / ccswarm / numbrone** | 编排 | 多 agent 编排：主管 + 泳道、YAML 流程、请求路由到各厂商模型 | 终端内 | 终端 | 不做（我们已有 34 模板 + 调度协议） |

---

## 三、补读的新项目：各自做了什么有用的事

### zoetrope（furkankly/zoetrope，1.2k star）
读 Claude Code 与 Codex 的 transcript，把一次会话画成流程图：主 agent、它派出的子 agent、每个跑的工具，
随会话进行实时更新。它把「回放」和「实时跟随」做成同一套引擎——回放时按会话自己的时间戳推进，实时时钉在最新边上。
只读、不联网，核心逻辑是纯库，同一份代码能编成终端二进制和 WASM（浏览器版）。
**对我们的价值**：我们只有 `hc run` 起的 agent，没有会话可视化。「agent 到底在干什么、卡在哪一步」目前只能靠猜。

### critty（crittylabs/critty，111 star）
把「审阅」做成终端里的一个台子：diff、Markdown 文档、问卷、批准单，都能在 agent 对话旁边并排打开。
选中行写评论或点批准，回车发回 agent，agent 改完还能在同一会话里开下一轮。它给每个 agent 装 skill，
所以是 agent 主动调用它，不是人去找它。内置 `critty doctor` 自检 skill、launcher、git 版本。
**对我们的价值**：这是全生态里「评审回路」做得最完整的一个，而且天然终端优先，和我们的使用习惯一致。

### tsk（smarzban/tsk，308 star）
一个共享任务板：人开 TUI，agent 用 CLI 读写同一份任务。核心动作是 `ctrl+s` 派活——
tsk 自动建 git worktree、开 Herdr workspace、起 agent，任务卡变成运行中的 agent。
清理时关 workspace、删 worktree，只有分支已合并才删分支，没提交的改动一律不动。
**对我们的价值**：它的「派活 = 建 worktree + 起 agent」这条链，和我们的 `work-items` 面板逻辑几乎一样，可以互相印证。

### herdr-board（nelsonPires5/herdr-board，201 star）
看板的每一张卡就是一段提示词，每一列是一个流水线阶段，可以给每列加系统提示词、设超时、指定成功/失败的去向。
自动列自动往下推，人工列卡住等人批。每个 agent 跑在可见的 Herdr 窗格里，标签固定为 `card-<id>`，
历史（评论、运行记录、重试、归档）都留在卡上。
**对我们的价值**：「列 = 阶段 + 人工闸门」这个模型比我们的三段式分组（待办/进行中/已完成）更能表达流水线。

### herdr-gitview（ChmaraX/herdr-gitview，73 star）
接管 app 的 Changes 面板：左边改动文件列表、右边语法高亮 diff，冲突/已暂存/未暂存分组，每文件带增删计数。
最有意思的是按 `Enter` 后 diff 面板**变成真的 nvim**（光标停在你正在看的那行），`:q` 回来。
另外它能算准「你的分支是从哪切出来的」，做 branch scope diff；review notes 会被打进任意 agent 的输入框（不代按回车）。
**对我们的价值**：`branch scope diff` 这个概念我们没做，但我们的 `work-items` / `wt-tree` 都需要「我这条分支改了什么」的准确口径。

### herdr-hunk-diff（jhochenbaum/herdr-hunk-diff，152 star）
基于 hunk 做的行内评论插件：自动定位到对应 worktree，用 hunk 熟悉的行内评论控件写批注，
一次 `prefix+shift+s` 把所有未发送评论合成一条 prompt 发给负责那个 worktree 的 agent。
两个细节做得比别家稳：评论每几秒自动存盘，关掉审阅窗口也不丢；已发送的评论默认从 hunk 里移除并记 id，不会重复发。
**对我们的价值**：「自动找对应 worktree + 批量合成一条发回」这套语义，正是我们右侧评审块要解决的核心问题。

### termscope（iurysza/termscope，71 star）
把终端输出变成跳转列表：扫当前窗口所有窗格的**可见**文本，找出真实存在的文件和 URL，
一个快捷键选中就在旁边打开（`file:line` 原样保留），链接交给浏览器。
找不到匹配就退回到全仓库选择器；它很保守——路径要对着磁盘校验存在，只看可见区域。
**对我们的价值**：这条最贴合用户「直接在终端跟 Codex 对话」的习惯——agent 报了个栈trace里的路径，一键就跳过去。

### herdr-radar（hhdebb/herdr-radar，213 star）
专门解决「一屏十几个 agent 时 Herdr 自带列表没法看」：完成的会话打勾直到你亲自去看过，
提问的 agent 挂问号直到它继续干活，闲置按时间分三档，整个行变暗表示放弃。
列表按项目分组、worktree 挂成树、最忙的项目排最前。作者已声明进入维护模式——因为 herdr-app 把大部分做进去了。
**对我们的价值**：它的状态语义（需你 / 工作中 / 完成 / 闲置 / 放弃）可以直接借来做我们 agents 栏的文案与排序规则。

---

## 四、herdr-mods（Better 系列）的方法论：这一节最值得抄

它功能上没比官方 mod 强多少，但方法论四条，我们全都能用：

1. **只用官方 mod API，绝不 patch 内置 mod。** 内置 mod 每次 app 升级会被重解压，patch 必丢。
   → 我们汉化走「抽取 → 过滤 → 翻译 → 回写」，正是这条的本地版。
2. **从内置 mod 里量出字号、圆角、间距，做成一套统一 token。** 不自己拍脑袋定样式。
   → 直接对应我们 `wt-tree/tokens.js` 的做法，应该推广到全部自研 mod。
3. **一个 mod 用 props 填多个位置。** 同一套视图挂不同 slot，避免复制粘贴。
4. **每个 mod 配 `mod.schema.json` 描述设置**，设置项自带校验与默认值。
5. **用 `node --test` 做测试，不装依赖。** 我们 `mods/work-items/model.test.js` 已经是这个路子。

---

## 五、终端优先：生态里做得好的终端侧体验

用户习惯直接在终端跑 Codex CLI 对话，所以「app 面板 + 终端」必须双向通。生态里做得对的四件事：

| 做法 | 代表项目 | 关键设计 | 我们能不能抄 |
| --- | --- | --- | --- |
| 审阅在终端里完成，app 只看状态 | critty、herdr-hunk-diff | 行内评论、批量合成一条 prompt、评论落盘不丢、已发不重发 | 能，但需要终端侧载体 |
| 任务板一份数据，人和 agent 各用一个界面 | tsk、herdr-board | 人用 TUI，agent 用 CLI/skill 读写同一份任务 | 能，`work-items` 已有数据层，缺 agent 侧接口 |
| 从终端输出里直接跳到文件 | termscope | 只扫可见文本、路径对磁盘校验、保留 `file:line` | 能，本机已有 nvim |
| 看懂 agent 在干什么 | zoetrope、herdr-bar、herdr-radar | 读 transcript 画流程图；状态符号；完成/提问的标记要一直挂到人处理为止 | 部分，取决于能不能拿到 transcript |

**判断**：我们的 app 侧是「观察台」，agent 真正干活的地方是终端。所以凡是需要「人写点什么给 agent」的功能
（评审意见、派活指令），**必须能在终端里完成**，app 面板只做查看与汇总。
否则就变成「用户在终端干活，评论却要点开另一个窗口」，回路断掉。

---

## 六、借鉴清单

### 6.1 我们已经有的（保持，不重造）

| 能力 | 现状 | 落在哪 | 说明 |
| --- | --- | --- | --- |
| 模板面板 + 搜索 | 官方 hc-templates，已汉化 | `mods/hc-templates/` | 官方实现优于自制 |
| 工作项面板 + 一键起 agent | 自研，含 GitHub issue/PR 分组 | `mods/work-items/` | 对标 mission-control 的队列 |
| 自研件管理 | 自研 | `mods/mod-manager/` | 对标 mod 管理面板 |
| 工作区树 | 已装在 app 侧，尚未进仓库 | 待入 `mods/wt-tree/` | 对标 Better Sidebar 的 worktree 嵌套 |
| 自动标签命名 | 已装 herdr-auto-title | `~/.config/herdr-app/mods/auto-title/` | 生态里三家都做，官方够用 |
| 界面汉化 | 全量流水线 | `i18n/`、`tools/` | 生态里没人做，我们的差异化 |
| 统一 token + node --test | wt-tree 已用 | `mods/*/tokens.js`、`mods/work-items/model.test.js` | 来自 Better 系列方法论 |

### 6.2 我们正在做的（别重复开工，注意对齐）

| 能力 | 落点 | 与生态的关系 | 验收标准 |
| --- | --- | --- | --- |
| 右侧评审块 | 主题布局右栏 | 对标 reviewr / hunk-diff 的行内评论 | 能从 diff 选行发起评论，评论能回到会话；空态写清用法 |
| 右侧 TODO 块 | 主题布局右栏 | 对标 ThinkRail 的会话计划 | 打开会话能看到它的计划；空态是「打开一个会话即可查看其计划」 |
| 左侧项目 / 工作区树 | `mods/wt-tree/` + 布局左栏 | 对标 Better Sidebar | 树里能展开项目、看 worktree 分支名，点开进主窗口 tab 不弹浮窗 |
| 提示词分层落地 | `skills/`、`templates/` | 生态里没人系统做 | 14 skill / 20 模板无描述重叠 |

### 6.3 值得马上抄的（按优先级）

| 优先级 | 抄什么 | 落在我们哪个文件 | 验收标准 |
| --- | --- | --- | --- |
| P0 | **评审回路**：diff 选行 → 写评论 → 批量合成一条 prompt → 送回对应 agent；未发送评论落盘，已发送不重发 | 新建 `mods/review-panel/`；数据与视图参考 `mods/wt-tree/diff.js` | 在任意 worktree 的 diff 上选 3 行写评论，一键发出后 agent 收到一条含行号的完整意见；关掉面板再开，草稿还在 |
| P0 | **上下文 / 配额可见**：每个 agent 的模型、上下文占用、剩余额度 | 新建 `mods/agent-usage/`，挂在 agents 栏 | 侧栏每个 agent 行显示剩余百分比；低于阈值时状态变色；对不可探测的 agent 显示「未知」而不是 0 |
| P1 | **终端侧评审入口**：让 Codex CLI 能直接把评论发回 | 新增 `skills/review-loop/`（落在 `~/.codex/skills/`） | 在终端里 `hc` 或 codex 会话中输入评论，命令直接投递到指定 worktree 的 agent；投递给错会话时明确报错 |
| P1 | **branch scope diff**：只显示「本分支相对分叉点的改动」 | `mods/wt-tree/git.js` 扩展 | 在合并了上游的分支上，不再显示上游带来的无关改动 |
| P1 | **状态语义**：需你 / 工作中 / 完成 / 闲置 / 放弃，完成与提问的标记要挂到人处理为止 | `mods/wt-tree/` 与 agents 栏渲染 | agent 提问后标记不消失，直到它继续工作或人亲自看过该窗格 |
| P2 | **终端输出跳转**：扫可见终端文本里的文件与 URL，一键在 nvim 打开 | 新建 `skills/term-jump/` 或 `tools/term-jump` | agent 报出的 `src/main.py:42` 能一键跳到该行；路径不存在时不误报 |
| P2 | **从终端一键起 agent**：与 app 侧 `work-items` 共用同一份工作项数据 | `tools/` 下新增 CLI + `mods/work-items/store.js` 抽公共读写 | 终端里 `hc work-items list` 能看到 app 面板里的同一批条目 |
| P2 | **统一 token 推广**：所有自研 mod 共用一套字号 / 圆角 / 间距 token | 新建 `mods/shared/tokens.js`，各 mod 改为引用 | 四个自研 mod 的面板间距、圆角、字号完全一致，且不再各写各的 |
| P3 | **模板块配置 schema**：给每个自研 mod 补 `mod.schema.json` | 各 `mods/*/mod.schema.json` | 设置项有类型校验和默认值，改坏了能报错而不是静默失效 |

### 6.4 不抄的（以及为什么）

| 不抄的东西 | 为什么 |
| --- | --- |
| app 侧 Git 面板全套（Better Changes / gitview / powertools git-panel） | 官方 `changes` mod 已在用，功能重叠；我们只补官方没有的 branch scope |
| 文件浏览器 / 文件预览（Better Files / file-viewer / powertools file-editor） | 终端侧有 nvim，app 侧再做一个是重复劳动；需求优先级低于评审回路 |
| 手机端 / Telegram / 浏览器远程（herdr-remote、ovis、collie、pairfob 等） | 我们的场景是本机单人工作台，远程客户端要维护另一套生命周期 |
| 会话流程图（zoetrope）、会话分析洞察 | 依赖读 Claude Code / Codex 的内部 transcript 格式，版本一改就坏；我们拿不到稳定的结构化历史 |
| 多 agent 编排框架（dori-superagent、ccswarm、numbrone、boadij/pi-herdsman） | 我们已经有 `musey run` 派工 + `docs/调度协议.md`，再套一层编排是重复抽象（2026-12-10 角色模板下线，原先的「34 个角色模板」依据已作废） |
| 看板流水线（herdr-board 的列 = 阶段 + 人工闸门） | 值得抄模型，但当前只有本机单人 + 一台 Mac 的资源，流水线闸门用不上；等真有多人协作再上 |
| 扩展市场 / 第三方 mod SDK | 我们的扩展单位就是 mod，不需要面向第三方的 SDK |
| herdr-radar 式的侧栏重做 | app 侧 agents 栏已有，我们只借它的状态语义，不重做列表 |
| 布局即代码（herdr-spreader 的 YAML 拉起整幅工作区） | 我们已经有唯一主题布局，再加一层 YAML 描述是双份真相 |

---

## 七、落地优先级总表

| 顺序 | 事项 | 类型 | 落点 | 依赖 |
| --- | --- | --- | --- | --- |
| 1 | 评审回路（评论送回 agent） | app + 终端双端 | `mods/review-panel/`、`skills/review-loop/` | 需要确认 mod 能否写入 agent 输入框 |
| 2 | 上下文 / 配额可见 | app | `mods/agent-usage/` | 需要各 agent CLI 的用量接口调研 |
| 3 | 状态语义落到 agents 栏 | app | `mods/wt-tree/` | 无 |
| 4 | branch scope diff | app | `mods/wt-tree/git.js` | 无 |
| 5 | 终端侧评审 / 派活 skill | 终端 | `skills/` | 第 1 项的数据层 |
| 6 | 终端输出跳转 | 终端 | `skills/term-jump/` | 需 nvim 在 PATH |
| 7 | 统一 token 与 mod schema 推广 | 工程 | `mods/shared/`、`mods/*/mod.schema.json` | 无，可随时做 |

---

## 八、方法与边界

- 项目清单来自 GitHub API：`topic:herdr`（2834 个仓库，按 star 排序取前若干）与搜索 `herdr mods`。
- 每个入表项目的功能描述均来自其仓库 README 原文；star 数为调研时的读数，仅用于排序，不代表质量。
- 生态里 mod（app 侧）与 plugin（TUI 侧）是两套不兼容的扩展机制，本文表格里已分别标注。
- 未做的事：没有跑这些项目、没有读它们的源码。本文的判断基于 README 声称的能力，不保证与实际实现完全一致。

---

## 附录：待办 / 计划 / 评审方向的项目复核（2026-12-09）

E8 要做的两块，本轮单独查了一遍（GitHub API 检索 + 读 README 原文），结论见
`docs/待办与评审方案.md` 第二节。三点要点：

**一、官方确实没有。** `herdrdev/herdr-app` 的 `defaults/mods` 共 24 个 mod，无计划/待办面板；
本机 `~/.config/herdr-app/mods` 里 `agents`、`changes`、`sheet-side`、`spaces`、`worktree`
源码全量 grep `todo|plan` 无命中。

**二、正文表里的一处更正。** `herdr-reviewr` 不是 app mod，是 **herdr plugin（TUI，ratatui）**——
`herdr plugin install persiyanov/herdr-reviewr` 装到终端窗格里，不占 Changes 面板。
能力对得上 E8：unified/split、四种 diff 范围、行/行段评论、`s` 一键把评论塞进 agent 输入框，
支持 Claude Code / Codex / OpenCode / Pi。

**三、待办侧的新发现（正文表里没有）。**

| 项目 | star | 形态 | 要点 |
| --- | --- | --- | --- |
| `dendenlarin/herdr-agent-plans` | 11 | app mod | 直接解决 E8 的待办块：Codex `PostToolUse` hook（matcher `^update_plan$`）采集计划，写 `~/.config/herdr-app/data/agent-plans/<terminal>.json`，面板显示阶段并可点圆圈标完成；按「终端 + 目录 + 标题里的 thread 名」定位 Codex 会话 |
| `aclima01/herdr-todos-windows` | 1 | TUI plugin | 镜像 Claude 的 `TaskCreate/TaskUpdate`，不吃 Codex |
| `pinkpixel-dev/herdr-tasks` | 2 | TUI plugin | agent 任务表放旁边分屏，agent 干活自动打勾 |
| `jasonrr/herdr-tally` | 8 | TUI plugin（Rust） | 项目级 todos + scratchpad，人与 agent 共用 |
| `plannotator` | 17004 | 浏览器本地 app | 注释计划/spec/消息 + 评审 diff + 一键回传 agent；覆盖 Codex/Claude/…；另有 `plannotator/herdr-annotate`（终端选字批注，826★）在正文表里 |

→ 「官方已有 / 社区已有可直接用 / 都没有」的三分类结果是：**官方没有；社区两个方向都有可参照的实现；
但都不是我们的形态**（一个要改 Codex 配置，一个在终端里不在面板里），所以是「照着自研」而不是「装」。

## 附录二：官方右栏机制与社区清单复核（2026-12-09）

**一、官方把右栏位和面板栈准备好了，缺的是内容。**

`~/.config/herdr-app/layouts/main.json` 的右栏是一个 `panel` 列（368px，默认 `hidden`），
里面是 `panel-body` 栈，现在只装 `files`、`changes` 两个块。
`sheet-tabs` 负责开关它，启用的面板白名单在 `shared("workspace.panels")`，默认 `["files","changes"]`
（`~/.config/herdr-app/mods/sheet-tabs/main.js:111-114`、`:243`）。
→ 自研块挂进布局即可，**不需要造新的面板机制**，也不需要动官方 mod。

**二、官方没有暴露「用户在 diff 里选了哪几行」的接口。**
官方 `changes` mod 自己跑 `git status --porcelain=v1 -z`（`changes/main.js:24-27`）和
`git diff`（`:243`），自己解析、自己画（`diffRows()` :78-89、`diffRow()` :288-296），
只有**文件级**选择（`:318`），没有行级选区。
`~/.config/herdr-app/herdr.d.ts` 里唯一的 selection 是**终端字符网格**
（`TerminalSelectionState{start,end}` / `TerminalCell{row,col}`，:282-288），跟 diff 行号不是一回事。
→ 行级评审只能自研 diff 视图；官方提交功能归官方，不重造。

**三、社区清单再查一遍（gallery 1409 个 mod + GitHub API + README 原文）。**
上表之外，待办侧还有 `mrcsxsiq/herdr-checklist`、`CMehlstaeubler/herdr-desk`、
`karun012/herdr-mod-kata-todo`、`MrBullet/herdr-stages`、`petertornstrand/herdr-app-human`；
评审侧还有 `vytasgavelis/herdr-reviewer`（17★）、`jakub-tucek/herdr-annotator`（13★）、
`sangit0/herdr-code-review`（9★）、`mantiq-com/herdr-commit-review`（3★）、
`jbped/herdr-mods`（Wingman，5★）、`jobace78/herdr-hunk-pane`（4★）、
`ratnadeep007/herdr-project-workflow`。
逐项的 star / 协议 / 能不能直接用 / 结论见 `docs/待办与评审方案.md` 第二节。

其中最贴近本项目形态的是 **`herdr-reviewer`**：只依赖 `git` + `hc`，
行级评论内联在行下，草稿按 scope 持久存，「Submit review」把所有评论合成一条带行号的消息
发给空间里正在跑的 agent。唯一冲突点：它**接管 Changes 面板的位置**，不是并排右栏。

→ 三分类最终结论：**官方没有；社区已有可直接用的若干个但形态都不对；
值得做的是借鉴交互与数据结构、自己落在我们的主题布局里。**
