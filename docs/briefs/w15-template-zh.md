# W15 社区角色模板 11 个的正文与描述中文化

> 2026-12-10：本文涉及的功能已按用户指令删除（LoopForge / 角色模板 / thinkrail 调研 / LoopX 目标面板），本文件仅作历史档案。

## 背景（已核实）
- 本机 11 个社区角色模板在 `~/.config/herdr-core/templates/*.md`（来源见 `tools/install-community-templates.sh`：
  fde-toolkit 5 个 + jeff-arn 6 个通用角色）。仓库自研模板 0 个，别再提「33 个自研模板」。
- 每个模板的 frontmatter：`name` / `description_en` / `description` / `command` / `source` / `license`。
  `description` 是给总管看的中文一句话（面板和 `musey roles` 都显示它），已经有一半是中文。
- **正文**（frontmatter 之后的行为指令）目前全是英文。
- `command` 已经是 `pi --model trae-cn/deepseek-v4.1-flash-max`（W11 做的），**不许动 command**。

## 你要做的事
1. 把 11 个模板的 `description` 全部写成地道、简洁的中文一句话（现在有的是英文，有的是半中半英）。
   - 说明这个角色干什么用，一句话，别写「这是一个用于…的专家」。
2. 把正文（角色行为指令）翻成中文：
   - 保持原意与约束强度（只读、只改哪、怎么汇报、什么不做），不要弱化也不要加码；
   - 保留命令、路径、字段名、工具名原文（`hc send`、`$HC_TERMINAL_ID`、`read-only`、`unresolved` 这类
     标识符和协议词不翻）；
   - 不要删段落，不要合并条目，一条一条对译。
3. `description_en` 保留英文原文（它是给英文环境/上游对照用的），只改 `description` 和正文。
4. 同步 `tools/install-community-templates.sh`（模板来源，装出来必须和本机一致），
   并在 `docs/社区模板.md` 里说明「11 个模板正文已中文化；`description_en` 保留英文」。
5. 验收：
   - `bash tools/acceptance/run-all.sh` 全绿（其中有一条断言要求 11 个模板 command 全是 pi + trae-cn，别改坏）；
   - `musey roles` 输出里每条 description 都能正常显示中文；
   - **pi 真跑 ≥1 个汉化后的角色**（例如 `musey run evidence-slice "<一个只读核实任务>"`），
     确认它按中文指令工作、有真实回复；留会话地址 + 截图到 `docs/screenshots/`。
6. 汇报里给出：11 个模板的汉化前后对照（每条一句话）、真跑证据、验收结果。

## 文件域
- `~/.config/herdr-core/templates/*.md`（11 个，只改 `description` 与正文）
- `tools/install-community-templates.sh`
- `docs/社区模板.md`
- `docs/screenshots/`（新增截图）

**不许动**：`mods/**`、`install.sh`、`layouts/**`、`bin/musey`、`tools/acceptance/**`、`i18n/**`、
`docs/需求台账.md`、`docs/TODO.md`、`docs/需求全量清单.md`、`docs/开发条例.md`、`docs/待办与评审方案.md`。

## 坑（已踩过）
- bash 3.2 + UTF-8 locale 会吃掉中文字面量的一个字节 → 你写的脚本里别放中文字面量。
- `hc send` 消息里别用反引号（zsh 会当命令执行）。
- 用 `hc ls --table` 找自己的会话地址（pi 里读不到 `HC_TERMINAL_ID`）。
- 模板正文不会进总管上下文，是拼进子会话第一条消息的 —— 改完要真跑一个角色才知道有没有把 agent 绕晕。

## 追加任务（重要，实测出来的真 bug，别跳过）

### 现象
子会话里 `hc send $HC_TERMINAL_ID` **打给它自己**，不是派它的父会话。
（证据：W11 的 t92 独立探针复现 —— 子会话里 `HC_TERMINAL_ID` = 子会话自己的地址 t92；
`hc ls --table` 里子会话挂在父会话下，但环境变量给的是自己。）
后果：11 个模板正文都写着「用 `hc send $HC_TERMINAL_ID` 回报父会话」，角色干完活把结果发给了自己，
总管收不到，等于白跑。

### 要修的两处
1. **模板正文（11 个）**：把「Report with `~/.local/bin/hc send $HC_TERMINAL_ID`」这类话改成
   「用**任务里给出的父会话地址**回报：`hc send <父会话地址>`。
   不要用 `$HC_TERMINAL_ID`——在子会话里它是它自己的地址」。中文正文同理。
2. **`bin/musey` 的 `cmd_run`**：派工时把**父会话地址**拼进任务文本再发出去。
   - 父会话地址取 `$HC_TERMINAL_ID`（`musey` 跑在 Herdr 终端里时它就是父会话地址）；
     拿不到就退化成一句「完成后用 `hc ls --table` 找到挂着你的父会话并回报」，并在输出里提示。
   - 追加的文本要短、要显眼，例如：
     `【回报】完成后用 hc send t6d 回报（t6d 是派你这个会话的父会话）；被卡住也立刻回报，不要静默等待。`
   - `musey run` 的**输出**里也要多打一行 `parent:  t6d`（拿不到就说明没有父会话）。

### 验证（硬要求）
- 派一个角色（建议 `evidence-slice`），让它**真的向父会话回报**，
  然后确认父会话（也就是派它的那一方）能收到它的消息 —— 用 `hc read <子会话地址>` 看它发出去的内容，
  并在父会话侧收到回报。留会话地址 + 截图。
- 断言别只查字符串：`tools/acceptance/check-musey.sh` 里加一条「模板正文不得再出现 `hc send $HC_TERMINAL_ID`」。

### 新增文件域
- `bin/musey`（只改 `cmd_run` 里拼任务文本与输出那一段，别动别的函数）
