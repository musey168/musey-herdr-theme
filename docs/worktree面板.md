# 工作区（worktree）面板

日期：2026-12-09　模块：`mods/worktrees/`　安装态：`~/.config/herdr-app/mods/`

> **2026-12-09 变更**：配套的 `mods/sidebar-todo/`（左下角待办入口）已按 Musey 指示撤销删除，待办回到右上角顶栏；`tools/patch_panel_todo.py` 一并删除。左栏现在只有 空间 / 智能体 / 工作区 三块。
>
> **2026-12-10 更新**：顶栏「项目」（LoopForge）与「目标」（LoopX）两个面板按用户指令先后下线，
> 顶栏一排现为「文件 / 待办 / 模板」。本文件正文里的按钮列表是 2026-12-09 的历史快照，已就地标注。

## 结论先行

1. 官方自带的 worktree 能力**不够用**：左侧栏只有**已经登记成 space 的** worktree 才会按仓库嵌套显示，终端里 `git worktree add` 建的检出在界面上完全看不见；官方 worktree 面板只有「新建 / 打开 / 删除」三个动作。
2. 因此自研 `mods/worktrees/`：面板挂在**左侧栏**，与官方「空间 / 智能体」并列（顺序：空间 → 智能体 → 工作区 → 待办）。每条检出给出分支、相对上游的 ahead/behind、未提交改动数、绝对路径、是否主检出，并能新建、派工、删除、归档。
3. 顶栏那排按钮保留「待办」（在右上角，与文件 / 项目 / 目标 / 模板 并列）；左栏不再有单独的待办入口。**2026-12-10 更新：「项目」「目标」两个按钮已下线，现与文件 / 模板 并列**
4. 官方 mod 的文件不手改：左栏布局由 `tools/patch_layout_worktrees.py` 改（幂等）；顶栏「待办」按钮由 `tools/patch_sheet_tabs.py` 插入（2026-12-09 起四个补丁脚本合并成这一个），不再摘除。

## 一、官方能力核实

| 结论 | 证据 |
| --- | --- |
| 官方 worktree 面板只有「新建 / 打开 / 删除」 | `~/.config/herdr-app/mods/worktree/main.js`：读 `git worktree list`（51 行）、`git worktree add`（219 行）、`git worktree remove`（271 行） |
| 官方「打开 worktree」= `run("space.new", {folder})` | 同上 236 行：打开检出时直接给它建一个 space（是新建 tab，不是切到已有空间） |
| 右侧菜单入口 | `~/.config/herdr-app/mods/sheet-side/menus.js` 118–127 行：主检出给「新建/打开 worktree」，链接检出才给「删除 worktree」 |
| **左侧栏只嵌套已经是 space 的 worktree** | `~/.config/herdr-app/mods/sheet-side/spaces.js` 361–386 行 `ordered()`：只把 `g.linked` 的**空间**挪到主检出下面；`check()`（294 行）里的 `linked` 靠 `git rev-parse --git-common-dir` 判定，且只对 space 的 cwd 生效 |
| 官方侧栏对 space 会显示分支与 ahead/behind | 同上 313–322 行：`branch`、`ahead`、`behind` 都在 `this.git[key]` 里 |
| 官方没有的东西 | 状态点、Needs You 计数、过滤框、项目分组、未提交改动数、已归档架、面板内派工 |

真机复核：`docs/screenshots/worktree/01-侧栏无worktree条目.png`——终端建的三个检出在左侧栏一条都不出现。

## 二、缺口逐条判断

参照 `docs/会话与worktree布局调研.md` 里 orca / ThinkRail 的逐条证据（该调研是历史考证，2026-12-10 用户指令删除了 thinkrail 相关的现行功能与待办项，本节只留当时的设计取舍）。

| 缺口 | orca / thinkrail 怎么做 | 官方有没有 | 本次 | 理由 |
| --- | --- | --- | --- | --- |
| 左侧按项目分组 | 按 repo 两级嵌套 | 部分有（只对 space） | **做**（面板内用仓库 chip 切换） | 终端建的检出官方看不到，必须自研一份完整清单 |
| 侧栏独立过滤框 | 按 host / project 过滤 | 无 | **不做** | 面板每次只显示一个仓库，芯片切换已经够用；再加过滤框是重复 |
| agent 状态圆点 | 琥珀=等你输入 / 绿=完成 / 红=阻塞失败 / 灰=空闲 | 无 | **做** | 派工闭环必须能一眼看出谁卡住了 |
| Needs You 计数 | 侧栏计数 | 无 | **做** | 同上，面板头部给一个总数 |
| 未读工作区加粗 | 不用徽章 | 无 | **不做** | 面板是清单不是消息流，没有未读概念 |
| 置顶 / 拖拽排序 | 支持 | 无 | **不做** | 本机 worktree 上限 4 个，排序收益低；想固定顺序有归档架 |
| Settled shelf（已归档） | 完成的收起来 | 无 | **做** | worktree 多了以后噪声大，折叠比删除安全 |
| 顶栏显示相对 origin 的位置 | thinkrail 顶栏带 PR 状态 | 侧栏对 space 有 | **做**（行内 ↑/↓ 数字） | 不做 PR 状态——官方无 PR 能力，做了就是假数据 |
| 顶部会话列表 | 两家都没有 | 已有 sheet-tabs | **不做** | 官方 agents 区已经覆盖 |
| 搬走官方 worktree 位置 | — | — | **不做** | 官方位置不动 |

## 三、面板用法

### 3.1 左侧栏

左栏从上到下是官方「空间」「智能体」，然后是自研的**工作区**面板，再下面是**待办**入口。

工作区面板每行一条检出：

- 状态点（有 agent 才有）：橙=等你输入，绿=完成，红=阻塞或失败，灰=空闲，蓝=干活中；鼠标悬停看文字。
- 分支名；主检出额外带「主检出」角标。
- 绝对路径。
- `↑N ↓N`（相对上游的 ahead/behind）；没有上游时显示「无上游」。
- 「未提交 N」；有 agent 时显示「N 个 agent」。
- 行尾「⋯」按钮，弹出行菜单（打开 / 派工 / 归档 / 删除）。

面板头部给 **Needs You** 计数；面板底部是「已归档 N」折叠架，展开可取回。

动作：

- **打开**：有对应 space 就 `space.select` 切过去，没有就按该目录建一个；都是主窗口 tab，**不弹浮窗**。
- **派工**：填任务，走 `hc run --bg --name <n> --cwd <dir> --label herdr.space=<id> -- pi --model trae-cn/deepseek-v4.1-flash-max "<任务>"`，worker 直接落在该 worktree 的 space 里（2026-12-10 角色模板下线后不再选模板，任务正文由人写）。
- **归档**：收进面板底部的「已归档」，随时取回。
- **删除**：有未提交改动时先问「存到 wip 分支再删 / 直接删 / 取消」。存 wip 的做法是 `git checkout -b wip/<分支>-<时间戳>` + `git add -A` + `git commit`；然后按该路径 `lsof +D` 找残留进程发 SIGTERM，再 `git worktree remove`。

### 3.2 命令面板入口

`mods/worktrees/mod.json` 里带 palette 入口「工作区」，搜得到后打开的是宽版对话框，同一份清单。

### 3.3 待办入口

（原 `mods/sidebar-todo/` 的左栏一行已删除。）待办改为顶栏右上角的面板按钮，点击后 `layout.select {stack:"panel-body", child:"todo"}` + `layout.show {id:"panel"}`，即切到右侧待办面板。

### 3.4 状态存储

面板自己的状态（已归档清单、上次看的仓库、上次错误、已执行过的 props）存在 `~/.config/herdr-app/data/worktrees/state.json`。不存 localStorage：应用给每个 mod 副本各发一份 localStorage，副本之间看不见对方。

## 四、命令行驱动（验收与脚本用）

面板接受 props，一次做一件事：

```bash
herdr-app do tab.new --mod worktrees --props '{"action":"create","branch":"feat/x","path":"/Users/csb/Desktop/repo-wt-x"}'
herdr-app do tab.new --mod worktrees --props '{"action":"open","path":"/Users/csb/Desktop/repo-wt-x"}'
herdr-app do tab.new --mod worktrees --props '{"action":"dispatch","path":"/Users/csb/Desktop/repo-wt-x","template":"代码审查","task":"看一下"}'
herdr-app do tab.new --mod worktrees --props '{"action":"archive","path":"/Users/csb/Desktop/repo-wt-x"}'
herdr-app do tab.new --mod worktrees --props '{"action":"delete","path":"/Users/csb/Desktop/repo-wt-x","keepWip":true}'
```

props 带一次性指纹（`propSignature` / `markPropDone`），app 热重载后旧副本不会把同一条命令再跑一遍（否则会凭空造出检出）。

## 五、单测

```bash
node --test mods/worktrees/model.test.js   # 16 项：解析、计数、状态点、wip 命名、进程、props 幂等
node --test mods/worktrees/ui.test.js      # 4 项：样式链必须带括号、导入名必须真实存在
```

`ui.test.js` 是被真机事故逼出来的：样式方法少写括号时面板在真机上白屏（not a function），
而 `model.test.js` 全绿，所以另立一层 UI 自检把这类问题挡住。

## 六、安装

三块东西，三种装法：

| 东西 | 装法 |
| --- | --- |
| `mods/worktrees/` | `install.sh` 第 21 行已经把 `mods/*/` 整目录拷到 `~/.config/herdr-app/mods/`，跑一次 install 就装上 |
| 左栏布局（工作区面板 + 待办入口的位置） | `python3 tools/patch_layout_worktrees.py`——改**已安装**的 `~/.config/herdr-app/layouts/musey-herdr-theme.json` 并 `layout.set` 生效 |
| 顶栏「待办」按钮 | **保持保留**（Musey 2026-12-09 指示放右上角）。插入由 `tools/patch_sheet_tabs.py` 负责，锚点用官方「文件」按钮 |

两个补丁脚本都不动仓库的 `layouts/` 和 `install.sh`（这两处由别的 worker 独占），
脚本本身幂等，重复跑不会把布局改坏——这是重解压机制下的硬要求：
app 升级会重解压内置 mod，跑完 install.sh 需要重新执行这两个脚本。

脚本各自的输出都带自测：布局脚本会连跑两遍 `patch()` 比对 JSON，
按钮脚本会把补丁再打一遍确认不再变化。

## 七、截图

`docs/screenshots/worktrees/`

| 文件 | 内容 |
| --- | --- |
| `01-左栏工作区面板.png` | 左栏自上而下：空间、智能体、工作区面板、待办入口 |
| `02-已归档架.png` | 面板底部「已归档 N」折叠架 |
| `03-新建worktree对话框.png` | 新建 worktree 表单（分支名 + 目录） |
| `04-行菜单.png` | 行尾「⋯」菜单：打开 / 派工 / 归档 / 删除 |
| `05-删除确认.png` | 删除前提示存到 wip 分支 |
| `06-左侧待办入口.png` | 左侧待办入口，点它切右侧待办面板 |
| `07-左栏整体（顶栏无待办）.png` | 整屏：左栏顺序 空间→智能体→工作区→待办，顶栏只剩 文件/项目/目标/模板（2026-12-10 后为 文件/待办/模板） |

官方侧栏看不到终端建检出的取证在 `docs/screenshots/worktree/`。

## 八、边界

- 本机 worktree 硬上限 4 个，面板不做这个限制，由人自己控制。
- 面板只管一个仓库；跨仓库用顶部芯片切换。
- 派工复用 `hc run --bg`，不另造一套调度。
- 归档只是折叠，不是删除；删除仍会真的 `git worktree remove`。

## 九、遗留

- **待办面板只剩左侧一个入口**：`mods/todo/mod.json` 没有 palette 入口，顶栏按钮移除后，左栏收起时进不去待办。要不要给 todo mod 加个 palette 入口，等主管定（该 mod 不在本任务可改范围内）。
- `layouts/` 与 `install.sh` 的合并由 w6/t87 负责；合并后需复跑本节两个补丁脚本。
