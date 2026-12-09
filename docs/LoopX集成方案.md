# LoopX 集成方案

依据：[LoopX 调研](./LoopX调研.md)。本文只说「我们做什么、不做什么、为什么」，代码细节在实现里。
范围：只新增 `mods/goals/` 与本文档；`layouts/`、`install.sh`、`mods/todo/`、`mods/projects/`、
`mods/hc-templates/`、`tools/` 一律不动，接线由主管统一做。

## 1. 结论先行

2026-12-09 拍板改了范围：**loopx 的所有核心功能我都需要**。
现在抄的是 LoopX 调研 §2 里判定「抄」的**全部**模块，只砍控制面那几件重资产。

抄的（10 个模块）：
1. **目标登记表**（Registry）：一张表看清所有目标。
2. **目标状态**：进行中 / 暂停 / 已完成 / 已放弃。
3. **验收合同**（Goal acceptance）：目标级 objective + 非目标 + 条款，条款绑定到工作项。
4. **验收条款细粒度状态**：待验 / 部分通过 / 未通过 / 等你确认 / 依据过期 / 已验收。
5. **待办状态机**：待办 / 进行中 / 受阻 / 搁置 / 已完成。
6. **汇总条**：目标、工作项、完成、卡住，外加「等你 N」。
7. **证据账本**：文件路径、路径:行号、截图路径挂到目标 / 工作项 / 验收条款上。
8. **人工闸门**（User gates）：到闸门停下来等人，界面有「等你」标识。
9. **决策作用域**（Decision scope）：决定按 action / lane / goal / project / global 哪一层生效。
10. **工作台分层**：总览 / 登记表 / 需要你 / 现在 / 结果。

仍然不抄：turn 协议、心跳、配额、租约、多机、IM 投影、宿主适配、capability 体系、遥测。

产出：一个纯面板 mod `goals`（面板标题「目标」），落在右上角那排面板按钮里，
实现「目标 → 工作项 → 验收条款 → 证据」的闭环，并能把一条结果一键插进终端派给 Codex。

## 2. 取舍表：抄什么 / 不抄什么

| LoopX 模块 | 抄不抄 | 理由 | 落在我们哪 |
| --- | --- | --- | --- |
| Goal acceptance：criteria（描述 + 验证命令） | **抄（简化）** | 核心资产。仍不跑命令，留「验收标准（文本）」 | 工作项的「验收标准」字段 + 目标级的验收条款 |
| AcceptanceVerification：`{criterion_id, passed, exit_code}` | **简化抄** | 我们不跑命令，就没有 exit_code。改成「证据（文本/链接）+ 人工验收勾选」 | 结果条目的「证据」字段 + 「已人工验收」勾选 |
| 「No caller-supplied pass/fail result is accepted」 | **抄（原则）** | 这是 LoopX 防止 agent 自宣布完成的核心。我们的做法：没有证据就点不亮「已完成」 | 完成状态的门槛逻辑 |
| requirement 中间态（unverified / stale / held / partial / accepted） | **抄（简化）** | 2026-12-09 拍板要全套。条款做成一等公民：目标级实体，挂在工作项上，六个细粒度状态 | 验收条款 `goal.criteria[].status`，面板里的条款状态芯片 |
| owner-pinned oracle（钉住 checker + 文件 sha256） | **不抄** | 我们不跑验证命令，钉住没有对象。证据是人给的链接或路径 | — |
| AcceptanceDocument 的 `bindings`（criterion 挂到 todo 上） | **抄** | criteria 挂在工作项上，绑定由 owner 确认 | 验收条款 `criterion.resultId` 绑定工作项，条款过关才算这项做完 |
| `confirmed_by: "owner"` | **抄** | 谁确认的要留痕 | 「已人工验收」勾选 + 记录时间 |
| Goal registry（一张表看清所有目标） | **抄（简化）** | 一张表看清所有目标：状态、完成数、等你数、截止 | 面板「登记表」视图 + 顶部汇总条 |
| Goal 状态机（active / retired / archived…） | **简化抄** | 四个状态够用：进行中 / 暂停 / 已完成 / 已放弃。标成「已达成」有门槛（工作项全完、条款全过、无闸门） | `goal.status`，目标行上的状态芯片，点一下换状态 |
| Todo 状态机（open/done/blocked/deferred）+ 优先级 P0–P4 | **抄（简化）** | 四个状态全抄（待办 / 进行中 / 受阻 / 搁置）+ 已完成；砍掉优先级 P0–P4 | 工作项状态，点圆点就流转；受阻单独进「需要你」 |
| Turn 协议（Decide/Execute/Validate/Commit） | **不抄** | 我们不做后台执行、不接管 agent | — |
| Heartbeat / scheduler hint / cadence / quota | **不抄** | 无自动执行，抄了就是纯负担 | — |
| Claim / Lease / handoff mode | **不抄** | 不做并发 agent 编排 | — |
| Decision scope（action/lane/goal/project/global） | **抄（简化）** | 2026-12-09 拍板要。抄「决定按哪一层生效」这层概念，不做作用域体系 | 决策记录（作用域 / 类型 / 结论 / 备注），面板「决策」入口 |
| User gates（owner/safety/publication 闸门） | **抄（简化）** | 2026-12-09 拍板要。到闸门停下来等人：闸门 pending 时工作项点不到已完成 | 人工闸门（owner / safety / publication / private），面板「闸门」入口 + 「等你」标识 |
| Evidence ledger（agent-scoped，JSONL 事件流） | **抄（简化）** | 2026-12-09 拍板要。证据挂到具体条目上：文件路径、路径:行号、截图路径 | 证据账本 `goal.ledger`，面板「证据」入口，验收条款过关的前提 |
| Capability / Provider / Extension 三层 | **不抄** | 我们不接外部系统 | — |
| Host adapters（Codex/Claude/DSH/…） | **不抄** | 我们不接管 agent，只往终端贴字 | — |
| Lark / GitHub / IM 投影 | **不抄** | 明确排除 | — |
| Personal Workspace 界面分层（Direction / Needs you / Now / Results） | **抄（简化）** | 2026-12-09 拍板要分层。抄这四层，再加一张登记表 | 面板五层：总览 / 登记表 / 需要你 / 现在 / 结果 |
| Session dash 的取舍原则「内部机制不渲染给操作者」 | **抄** | 面板只显示人和结果，不显示状态机 | 整体 UI |
| Presets / Reward Memory / Explore / Periodic Report / Issue Fix 等能力包 | **不抄** | 与面板闭环无关 | — |
| Usage ping / 遥测 | **不抄** | 我们不做任何网络请求 | — |

## 3. 我们的落点

### 3.1 面板位置

- **mod 目录**：`mods/goals/`
- **mod id**：`goals`
- **面板标题**：`目标`
- **布局位置**：和「待办」一样，进 `panel-body` 栈（节点 id `goals`），不新开第四列，
  免得把终端挤窄。
- **右上角按钮**：文案「目标」，图标 `mods/goals/mark.svg`，画法照抄 `sheet-tabs` 里
  现有的「模板」按钮（`h_flex().id("panel-goals").h(28).px(9).gap(6)...`）。
  按钮由主管在 `sheet-tabs/main.js` 里加一行（挨着 `todoButton()`），行为跟 `todoButton()` 一样：
  `choosePanel(space, on ? null : "goals")`。

### 3.2 界面分层

面板分五层（工作台分层），顶部一段切换，下面是这一层的内容：

```
┌ 目标 ─── 目标3 · 工作项8 · 完成4 · 卡住2        [等你 3] ┐  ← 汇总条
│ [搜索框]                                              │  ← 搜索
│ [总览3][登记表3][需要你3][现在1][结果4]                │  ← 工作台分层
│ [全部8][待办3][进行中1][已完成4]                        │  ← 状态过滤（只在总览层）
├───────────────────────────────────────────────────────┤
│ ▾ [进行中] 目标A  2/3  [等你 1]        [＋] [✎]        │  ← 目标行：状态芯片可点
│    合同 2/3  闸门 1  决策 1  证据 3                    │  ← 四个模块入口
│    ○ 结果1  验收标准…                                  │
│      [已验收]  ← 验收条款状态芯片，点一下换状态        │
│ ▸ 目标B                                               │
└───────────────────────────────────────────────────────┘
```

- **总览**：方向与进展。目标树 + 每条工作项的验收标准、证据、绑定的验收条款。
- **登记表**：一张表看清所有目标（状态 / 完成数 / 等你数 / 截止）。
- **需要你**：闸门等你确认、决策等你拍板、验收条款没过、受阻的工作项，每条带处理按钮。
- **现在**：正在做的事和被搁置的事。
- **结果**：已完成的工作项、已验收的条款、整个证据账本。

### 3.3 交互闭环

1. **新建目标**：标题（必填）+ 目标描述 + 不做什么 + 可选截止 + 目标状态。
2. **加工作项**：标题（必填）+ 验收标准（必填，文本）+ 可选证据 + 状态。
3. **改状态**：点圆点就流转，待办 → 进行中 → 受阻 → 搁置 → 已完成。
   **「已完成」有门槛**：要有证据或勾「已人工验收」，没有闸门卡着，绑定的验收条款要全过；
   不满足就不写盘，页脚写清缺什么。
4. **验收条款**：点条款芯片流转六个状态；条款要「已验收」也必须有证据或人工勾。
5. **人工闸门**：加一个闸门（「要你点头的事」），闸门 pending 时那条工作项点不到已完成，
   目标行和汇总条上有「等你」标识；在「需要你」层点放行 / 否决。
6. **决策作用域**：记一条决策（作用域 / 类型 / 结论 / 备注）；先不拍就进「需要你」层。
7. **证据账本**：证据挂到目标 / 工作项 / 验收条款上，形态是文件路径、路径:行号、截图路径。
8. **插进终端**：选中一条工作项 → 写剪贴板 → focus 终端 → paste。
   插进去的文本包含：目标、目标描述、工作项、验收标准、证据、验收条款、等你确认。
9. **列表里能看到每条的验收标准与证据**，条款状态芯片一眼可见。
10. **搜索 / 按状态过滤**：搜索命中目标的标题、描述、工作项的标题、验收标准、证据。
11. **顶部汇总**：目标数、工作项数、完成数、卡住数，外加「等你 N」。

### 3.4 和已有功能的边界（防重复）

| | 待办（`mods/todo/`） | 项目/需求清单（`mods/projects/`，另一会话） | **目标（本 mod）** |
| --- | --- | --- | --- |
| 是什么 | agent 自己写的执行计划 | 人手写的需求条目 | **一条目标下的可验证结果** |
| 数据从哪来 | Codex 会话日志里的 `update_plan` | 人写的清单文件 | **人写的目标 + 验收标准 + 证据** |
| 谁是作者 | agent 写，人可改 | 人写 | **人写目标与验收标准** |
| 人改完 | **回灌给 agent**（`hc send`） | 不回灌 | **不回灌**，只在你点「插进终端」时把一条结果贴过去 |
| 完成判定 | agent 说 done | 无 | **必须有证据或人工验收** |
| 面板标识 | 标题「待办」 | 标题待定 | **标题「目标」+ 一行说明「目标 → 可验证结果 → 证据；没证据不算完成」** |

三者一眼能分：标题不同、图标不同，副标题写清各自的一句话说明。
「待办」跟「目标」的区别用一句话说清：**待办是 agent 的计划，目标是你要的结果和验收标准。**

## 4. 不做的东西

明确排除，做了就是造重复功能或引新负担：

- ❌ 不做后台常驻服务、心跳、定时器、调度器。
- ❌ 不做多机 / 团队协作：无 registry、无租约、无 lease、无并发 agent 编排。
- ❌ 不接 IM / 飞书 / GitHub，不发通知，不做任何网络请求。
- ❌ 不跑验证命令（不执行 `validation_argv`），不做 sha256 钉住。
- ❌ 不接管 agent 配置，不改 Codex / Claude 的任何设置。
- ❌ 不回灌计划给 agent（那是「待办」的事）。
- ❌ 不做权限体系 / 角色 / 审批流：闸门只有「等你点头」这一档，决策只有作用域和结论。
- ❌ 不做数据库：不用 SQLite，不装任何依赖。
- ❌ 不做无限层级：一层目标 + 一层工作项 + 一层验收条款，到顶。
- ❌ 不做目标归档 / 回收站（有「删除目标」一个动作即可）。

## 5. 数据落盘

### 5.1 路径与结构

```
~/.config/herdr-app/data/musey-goals/goals.json
```

单个 JSON 文件，结构：

```json
{
  "version": 1,
  "goals": [
    {
      "id": "g_20260912ab34",
      "title": "把 LoopX 接进面板",
      "intent": "让面板能看见目标的验收标准和证据",
      "nonGoals": "不做后台执行",
      "due": "2026-12-31",
      "status": "active",
      "done": false,
      "createdAt": 1765300000000,
      "updatedAt": 1765300000000,
      "results": [
        {
          "id": "r_20260912cd56",
          "title": "调研文档写完",
          "criteria": "docs/LoopX调研.md 里每条结论都能指到出处",
          "evidence": "docs/LoopX调研.md",
          "verifiedBy": null,
          "status": "done",
          "createdAt": 1765300000000,
          "updatedAt": 1765300000000
        }
      ],
      "criteria": [
        {
          "id": "c_20260912ef78",
          "description": "每条结论都能指到出处",
          "status": "accepted",
          "note": "",
          "resultId": "r_20260912cd56",
          "verifiedBy": "2026-12-09",
          "updatedAt": 1765300000000
        }
      ],
      "gates": [
        {
          "id": "gate_20260912ab90",
          "kind": "owner",
          "title": "发布前要你看一眼",
          "resultId": "r_20260912cd56",
          "criterionId": "",
          "status": "pending",
          "note": "",
          "decidedBy": "",
          "decidedAt": 0,
          "createdAt": 1765300000000
        }
      ],
      "decisions": [
        {
          "id": "d_20260912ab12",
          "scope": "goal",
          "kind": "direction",
          "title": "后台执行这一轮要不要也做进来",
          "note": "",
          "outcome": "",
          "decidedBy": "",
          "at": 1765300000000
        }
      ],
      "ledger": [
        {
          "id": "e_20260912ab34",
          "kind": "line",
          "ref": "docs/LoopX调研.md:12",
          "note": "",
          "targetType": "criterion",
          "targetId": "c_20260912ef78",
          "at": 1765300000000
        }
      ]
    }
  ]
}
```

字段说明：

| 字段 | 含义 |
| --- | --- |
| `version` | 文件结构版本，1。仍不做迁移（读不懂就当空库） |
| `goal.id` | `g_` + 时间戳 base36，稳定唯一 |
| `goal.intent` | 一句目标描述（验收合同的 objective） |
| `goal.nonGoals` | 这次不做什么 |
| `goal.due` | 截止日期 `YYYY-MM-DD` |
| `goal.status` | `active` / `paused` / `done` / `dropped` |
| `goal.done` | 由 `status === "done"` 派生，不用手填 |
| `goal.criteria[]` | 验收条款：`description` + 六档 `status` + 绑定的 `resultId` + 人工验收 `verifiedBy` |
| `goal.gates[]` | 人工闸门：`kind` + `title` + 挂在哪个工作项 / 条款 + `status` + 谁拍的 |
| `goal.decisions[]` | 决策：`scope`（五层）+ `kind` + `outcome`（空 = 等你拍板）+ `decidedBy` |
| `goal.ledger[]` | 证据账本：`kind`（文件 / 行号 / 截图 / 说明）+ `ref` + 挂在目标 / 工作项 / 条款上 |
| `result.status` | `todo` / `doing` / `blocked` / `deferred` / `done` |
| `result.criteria` | 工作项自己的验收标准文本（**必填**） |
| `result.evidence` | 证据（路径 / 链接 / 一句话），可空 |
| `result.verifiedBy` | 人工验收标记；非空表示人已确认过，时间戳字符串 |

### 5.2 为什么是 JSON 不是 SQLite

- 我们的 mod 是 JS。Node 的 `node:sqlite` 要 Node ≥ 22.5（实验）/ ≥ 24（稳定），
  Herdr mod 运行时的 Node 版本我们没法保证；为了一个几十条记录的清单去赌运行时版本，不值。
- 引入 SQLite 就要引入原生依赖或外部二进制，直接违反「不引入新依赖」。
- 数据量级：几十个目标、几百条结果，单文件几 KB。JSON 一次性读写没有性能问题。
- 写入用 Herdr 自带的 `writeTextFile(path, text, expected)`：它在底层做**原子替换 + 比对写入**
  （读到的内容变了就拒绝写），正好满足「不丢别人的改动」。配一个 `mkdir -p` 建目录即可。

迁移策略：现在不做。若以后结构变了，加 `version` 字段并按版本分支读；不引入迁移框架。

## 6. 状态与规则的细节

### 6.1 工作项的状态

```
待办 (todo) → 进行中 (doing) → 受阻 (blocked) → 搁置 (deferred) → 已完成 (done)
```

点圆点循环一圈回到「待办」。「已完成」有门槛，三条都要满足：

- **`evidence` 非空** 或 **`verifiedBy` 非空**（人工验收）；
- 没有 pending 的闸门挂在它身上；
- 绑在它身上的验收条款全部 `accepted`。

不满足就不写盘，页脚写清缺什么（例如「闸门等你确认：发布前要你看一眼」）。
状态可以往回改（比如发现证据过期），没有强制单向。

### 6.2 验收条款的状态

```
待验 (unverified) → 部分通过 (partial) → 未通过 (failed)
                 → 等你确认 (held) → 依据过期 (stale) → 已验收 (accepted)
```

点条款芯片循环一圈回到「待验」。「已验收」同样有门槛：这条要么挂了证据
（账本里 `targetType=criterion` 的条目），要么勾了「已人工验收」。

### 6.3 闸门与决策

- **闸门**：`owner` / `safety` / `publication` / `private` 四种，pending 时挂住工作项，
  界面上的「等你」标识就是它。人点「放行」记 `decidedBy=owner` 和时间。
- **决策**：作用域五层（`action` / `lane` / `goal` / `project` / `global`）+ 类型 +
  结论（批准 / 否决 / 取消）。结论留空就是「等你拍板」，进「需要你」层。

### 6.4 「卡住」的派生定义

卡住是**派生**的，不是一个可写状态：

> **卡住 = 状态仍是「待办」，但已经填了验收标准，且距上次更新 ≥ 7 天。**

含义：你已经定义清楚要什么、但一周没动它。这是最值得看一眼的那批。
面板在结果条目上用一个小圆点标出来。

### 6.5 插进终端的文本

跟「提示词模板」的插入方式一致：写剪贴板 → focus 终端 → paste。贴过去的文本：

```
【目标】把 LoopX 接进面板
【目标描述】让面板能看见目标的验收标准和证据
【结果】调研文档写完
【验收标准】docs/LoopX调研.md 里每条结论都能指到出处
【证据】docs/LoopX调研.md
【已人工验收】
【验收条款】每条结论都能指到出处（已验收）
【等你确认】发布前要你看一眼
```

证据为空时那一行不出现；人工验收过加一行「【已人工验收】」；
绑了验收条款就逐条带上；这条工作项身上有 pending 闸门就带一行「【等你确认】」。

## 7. 文件清单

| 文件 | 作用 |
| --- | --- |
| `mods/goals/mod.json` | `{ "place": "none", "title": "目标" }` |
| `mods/goals/model.js` | 纯逻辑：状态、校验、过滤、汇总、插入文本生成（无 Herdr 依赖，可单测） |
| `mods/goals/store.js` | 读写 `goals.json` |
| `mods/goals/main.js` | 面板 UI |
| `mods/goals/mark.svg` | 右上角按钮图标 |
| `mods/goals/model.test.js` | 单测（`node --test`） |
| `mods/goals/ui.test.js` | UI 层自检（`node --test`）：链式方法不能漏括号、导入的名字必须在真实 d.ts 里存在 |

## 8. 真机验收记录

2026-12-09，Herdr 真机（`~/.config/herdr-app`），布局 `musey-herdr-theme` 的
`panel-body` 栈切到 `goals`。

**第一次装上去是白屏。** 右侧面板报：

```
This view could not be rendered
not a function
  at header (.../mods/goals/main.js)
  at render (.../mods/goals/main.js)
```

根因：gpui 的样式方法是**要调用的**，`truncate` 写成 `.truncate` 拿到的是方法
本身，再往后的 `.text_size(...)` 就不是函数了。`main.js` 里有 10 处漏了括号：

| 漏括号 | 位置 |
| --- | --- |
| `.flex_none` | header 标题、目标行、结果行 |
| `.truncate` | header 统计、目标标题、结果标题、页脚 |
| `.items_center` | 搜索框 |

对照证据：`mods/projects`、官方 `files` / `changes` / `sheet-tabs` / `sheet-side`
同一批写法全部带括号；`~/.config/herdr-app/gpui-kit.d.ts` 里它们都声明成方法
（`truncate<Self extends Element>(this: Self): Self`）。所以不是 `summary` 的
问题，也不是 `image()` 的问题，是写法。

修法是补上括号，功能一行没删。补完之后：

- 面板正常渲染：标题栏、搜索框、状态筛选、目标树、验收标准、证据、卡住标记、
  插入终端按钮都在（截图：`docs/screenshots/goals.png`）
- 「加一条结果」弹窗也正常：`Input` / `Textarea` / 状态段 / 已人工验收 / 保存按钮
  都能画出来
- `node --test mods/goals/model.test.js` 13 项全过
- `node --test mods/goals/ui.test.js` 4 项全过

**为了让下一次不再靠肉眼发现**，加了 `mods/goals/ui.test.js`：

1. 扫 `main.js` 里每一条从 `div()` / `h_flex()` / `v_flex()` / `svg()` /
   `image()` / `Input.new` / `Textarea.new` 出发的链，凡是没写成调用（漏括号）
   的样式方法一律报错。不依赖 d.ts，CI 上也拦得住。
2. 从 `gpui-kit` / `gpui-base` / `herdr` 导入的每个名字，都要在本机真实的
   `gpui-kit.d.ts` / `herdr.d.ts` 里存在（找不到 d.ts 时这条跳过）。

## 9. 本轮落地实况（2026-12-09，票 W8）

范围：把 LoopX 调研 §2 里判定「抄」的模块全部做实。代码只动 `mods/goals/`，
本文件补落地实况；`layouts/`、`install.sh`、`mods/todo/`、`mods/projects/` 没碰。

### 9.1 十个模块各自的落点

| 模块 | 数据 | 界面入口 |
| --- | --- | --- |
| 目标登记表 | `goal.status` + 进度派生 | 「登记表」视图，一行一个目标；顶部汇总条 |
| 目标状态 | `goal.status`（四态） | 目标行的状态芯片，点一下换状态；编辑目标弹窗里也能选 |
| 验收合同 | `goal.intent` / `goal.nonGoals` / `goal.criteria[]` | 目标下的「合同」入口：目标、不做什么、条款清单（可加条款） |
| 验收条款细粒度状态 | `criterion.status`（六态） | 工作项下面的条款芯片，点一下流转；「合同」和条款弹窗里也能改 |
| 待办状态机 | `result.status`（五态） | 工作项前面的圆点，点一下流转；编辑弹窗里有状态段 |
| 汇总条 | 派生 | 顶部一行：目标 / 工作项 / 完成 / 卡住 + 「等你 N」 |
| 证据账本 | `goal.ledger[]` | 目标下的「证据」入口；条款弹窗里能直接挂证据 |
| 人工闸门 | `goal.gates[]` | 目标下的「闸门」入口；「需要你」层里放行 / 否决；目标行有「等你」标识 |
| 决策作用域 | `goal.decisions[]` | 目标下的「决策」入口；「需要你」层里批准 / 否决 |
| 工作台分层 | `VIEWS` | 顶部五段：总览 / 登记表 / 需要你 / 现在 / 结果，每段带计数 |

### 9.2 门槛规则（都在 `model.js`，有单测）

- 工作项要「已完成」：有证据或人工验收 + 没有 pending 闸门 + 绑定的条款全过。
- 验收条款要「已验收」：挂了证据或人工验收 + 没有 pending 闸门。
- 目标要「已完成」：工作项全完 + 条款全过 + 没有 pending 闸门。
- 不满足就不写盘，界面写清缺什么。

### 9.3 验收结果

- `node --test mods/goals/*.test.js`：29 项全过（model 25 + ui 4）。
- 装机：`cp -R mods/goals/* ~/.config/herdr-app/mods/goals/`，`herdr-app check` 通过。
- 截图：`docs/screenshots/goals-core.png`（总览层，能看到汇总条、五层计数、目标状态芯片、
  四个模块入口、条款状态芯片、等你标识）、`docs/screenshots/goals-needs.png`（「需要你」层，
  闸门带放行 / 否决、决策带批准 / 否决、条款带「去处理」）。
- 写盘路径用桩 `herdr` 模块跑过一遍：`decideGate → writeState → readState` 落盘读回一致。

### 9.4 遗留

- 面板的「层」是面板自己的状态，刷新后回到总览；没有做 URL / 命令级深链。
- 闸门只有「等你点头」一档，没有多级审批链。
- 决策只记作用域和结论，没有做作用域继承（一条项目级决策自动覆盖子目标）。

## 10. 待主管接线

- mod 名：`goals`
- 面板标题：`目标`
- 右上角按钮文案：`目标`，图标 `mods/goals/mark.svg`
- 布局：`panel-body` 栈里加一个 `{ "id": "goals", "type": "block", "content": { "mod": "goals" } }`
- 按钮行为：跟「待办」一致，`choosePanel(space, on ? null : "goals")`
