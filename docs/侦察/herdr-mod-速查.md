# Herdr mod 速查

写给没读过 Herdr 源码的 agent。读完这一篇，应该能直接写出一个能跑、能进布局、能被调试的 mod，不必再翻 `AGENTS.md` 或官方 mod 源码。

事实来源：本机 `herdr-app --skill`、`~/.config/herdr-app/AGENTS.md`、`~/.config/herdr-app/herdr.d.ts`、官方 `sheet-side` / `sheet-tabs` mod，本仓库 `mods/hc-templates`。下文命令都实测过。

---

## 1. mod 是什么

一个 mod 就是一个目录，里面有一个默认导出的 `View` 子类。Herdr 调用它的 `render()`，把返回的元素画到布局里的一个 block 上。

没有构建步骤，没有 npm，没有打包。`main.js` 就是全部运行时。

### 目录结构

```
~/.config/herdr-app/mods/<name>/
  mod.json      元数据（必需）
  main.js       视图代码：default export 一个 extends View 的类（必需）
  link.js       可选：终端 Ctrl/Cmd 点击的处理器，导出 handleLink
  model.js      可选：自己拆出来的纯逻辑模块
  store.js      可选：读外部数据（文件、目录）的模块
  icons/*.svg   可选：图标
  mark.svg      可选：标记图（tab 栏按钮上显示）
```

`<name>` 就是目录名，也是布局里 `"content": {"mod": "<name>"}` 引用的名字。

本仓库的 `mods/hc-templates/` 是源码版本，`install.sh` 会把它拷进 `~/.config/herdr-app/mods/`。开发时改仓库那份，跑 `install.sh`（或直接拷贝）同步过去。

官方 mod（`sheet-side`、`sheet-tabs`、`files` 等）属于 Herdr，每次启动会被整体覆盖。要改先克隆：

```sh
herdr-app do mod.clone '{"name":"files","as":"my-files"}'
herdr-app do layout.clone '{"name":"main","as":"my-layout"}'
```

---

## 2. 最小可跑骨架

新建 `~/.config/herdr-app/mods/hello/`：

**mod.json**

```json
{ "place": "none", "title": "Hello" }
```

**main.js**

```js
import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { theme, props, checking } from "herdr";

export default class Hello extends View {
  init(_props, cx) {
    this.count = 0;
    // check 期间 init() 也会真的跑，别在这里做副作用（起进程、写文件）。
    if (checking()) return;
  }

  render(cx) {
    const t = theme();
    const p = props() ?? {};
    return v_flex().id("hello").size_full().p(12).gap(8)
      .bg(t.background).text_color(t.foreground)
      .child(div().text_size(15).font_semibold().child(p.title ?? "Hello"))
      .child(h_flex().gap(8).items_center()
        .child(div().text_size(13).child(`点了 ${this.count} 次`))
        .child(div().id("hello-btn").h(28).px(12).rounded(7)
          .bg(t.raised).text_size(13).cursor_pointer()
          .hover((s) => s.bg(t.hover))
          .on_click((_e, cx) => { this.count += 1; cx.notify(); })
          .child("加一")));
  }
}
```

验证：

```sh
herdr-app check ~/.config/herdr-app/mods/hello
# check passed: ~/.config/herdr-app/mods/hello
```

再把它挂进布局（见第 5 节），运行中的窗口会自动热重载。

### 生命周期三件事

| 钩子 | 何时跑 | 干什么 |
|---|---|---|
| `init(props, cx)` | 视图创建时一次 | 建状态、`cx.timer`、`cx.spawn`、focus handle |
| `render(cx)` | 每次 `cx.notify()`、热重载、宿主数据变化 | 纯描述 UI，不要在这里做副作用 |
| `close(cx)`（可选） | 副本所在 pane/tab/弹层被关掉、应用退出 | 收尾，最多等 250 ms |

`render` 不该被当成轮询。它在空间、智能体、终端、焦点、主题、共享状态变化时也会自动重跑。

---

## 3. mod.json 字段

| 字段 | 类型 | 含义 | 常见取值 |
|---|---|---|---|
| `place` | string | Herdr 第一次发现这个目录时，自动把它停靠到哪 | `"none"`（只在布局里出现）、`"right"`、`"left"`、`"top"`、`"bottom"` |
| `title` | string | 命令面板、mod 管理器里显示的名字 | `"Hello"` |
| `size` | number | 首次停靠时的宽/高（px） | `320` |
| `focusable` | bool | `true` 时 `pane.go` 能把键盘交给这个副本 | 默认 `false`；需要自己处理 `nextCommand()` 收到的 `"focus"` |
| `overlay` | object | 这个 mod 作为弹层打开时的默认尺寸 | `{"kind":"dialog","width":560,"height":300}`；`kind` 可为 `dialog`/`popup`/`window`，还可带 `at`、`offset`、`frame:"none"` |
| `palette` | array | 往命令面板里加条目 | `[{"title":"…","command":"mod.open","args":{"name":"hello"},"group":"Mod","words":"…"}]` |
| `link_handlers` | array | 接管终端里的可点链接 | `[{"kind":"file","pattern":"(?i)\\.png$"}]`；`kind` 为 `file`/`url`，pattern 是 Rust 正则（search 语义） |

要点：

- 个人布局里的 mod 一律写 `"place": "none"`，位置完全交给布局。第一次被发现时 Herdr 才会按 `place` 塞一个副本进当前布局，之后由布局说了算。
- `palette` 里可以用应用命令（带 `args`），也可以用本 mod 自己的 `<mod>.<command>`（不带 `args`，需要有一个已显示的副本在 `nextCommand()` 里等着）。`group` 默认 `"Mod"`，`"Recent"` 是保留组。
- `link_handlers` 存在时，mod 还需要 `link.js` 导出 `handleLink(click)`，返回 `"handled"` 或 `"pass"`。

---

## 4. 组件速查

风格是 GPUI 的链式 builder，snake_case 方法名。

### 容器与布局

```js
import { View, div, svg, image } from "gpui-kit";     // 基础元素
import { v_flex, h_flex, ScrollHandle, InputState, Input,
         TextareaState, Textarea, EditorState, Editor } from "gpui-base";

v_flex()          // 纵向 flex
h_flex()          // 横向 flex
div()             // 一个普通块

.size_full()      // 撑满父容器
.flex_1()         // 占据剩余空间
.flex_none()      // 不伸缩
.gap(n) .p(n) .px(n) .py(n) .pt(n) .pr(n) .pb(n) .pl(n)
.w(n) .h(n) .size(n) .min_w(n) .max_w(n) .min_h(n) .max_h(n)
.items_center() .items_start() .items_end()
.justify_center() .justify_between() .justify_start() .justify_end()
.relative() .absolute() .top(n) .right(n) .bottom(n) .left(n)
.overflow_y_scroll() .overflow_y_scrollbar()   // 需要 ScrollHandle 时用 scrollbar
.overflow_hidden()
.rounded(n) .rounded_full()
.border(n) .border_color(c)
.bg(c) .text_color(c) .opacity(n)
.text_size(n) .font_semibold() .font_medium() .truncate()
.id("唯一字符串")  // 事件绑定前必须先有 id
.child(x)         // 单个子元素，可以是字符串
.children([a,b])  // 多个
.when(cond, el => el.foo())   // 条件样式
.hover(el => el.bg(c))        // 悬停样式
.tooltip("提示")
```

### 文本

```js
div().text_size(13).child("直接写字符串")
div().child(`模板字符串 ${x}`)
```

Markdown 用 `TextView.markdown(id, text)`（来自 `gpui-base`）。代码高亮编辑器用 `EditorState.new({language:"markdown", value, font_family, syntax:{keyword, string, comment, ...}})` + `Editor.new(state)`。

### 按钮

`gpui-base` 的 `Button`/`Checkbox`/`Switch` 是无样式的，要自己套一层。实际最省事的是自己搭：

```js
const t = theme();
div().id("btn-save").h(28).px(12).rounded(7).gap(6)
  .items_center().justify_center()
  .bg(t.solid).text_color(t.solid_foreground).text_size(12).font_semibold()
  .cursor_pointer().hover(s => s.opacity(0.88))
  .on_click((e, cx) => { /* … */ })
  .child("保存")
```

按钮在自己的 `window_drag` 布局块里时，要吞掉按下事件，否则点按钮会拖动窗口：

```js
.on_mouse_down("left", (_e, cx) => cx.stop_propagation())
```

### 图标与图片

路径相对 `~/.config/herdr-app`：

```js
svg("mods/<name>/icons/<file>.svg").size(14).flex_none().text_color(t.muted)  // 单色图标，跟随文字色
image("mods/<name>/mark.svg").w(16).h(16).flex_none()                        // 彩色图片
```

`svg()` 出来的图标用 `.text_color()` 染色；`image()` 保持原色。存盘后资源会热更新到所有引用它的 mod。

### 输入框

```js
import { InputState, Input, TextareaState, Textarea } from "gpui-base";

// init() 里建
this.input = InputState.new({ value: "", placeholder: "搜索" });
this.input.on("change", (_e, cx) => cx.notify());   // 每次改值触发重绘

// render() 里画
div().id("search").h(30).px(9).rounded(7).border(1).border_color(t.border)
  .bg(t.background).cursor_text()
  .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
  .child(Input.new(this.input).flex_1().min_w(0).h_full().text_size(13))
```

取值 `this.input.value()`。想让输入框拿到键盘，调用 `this.input.focus()`（在 `init` 里直接调无效，要在下一帧，用 `cx.spawn(async cx => { await cx.sleep(0); this.input.focus(); })`）。用完 `release()` 释放。`TextareaState`/`Textarea` 同理，多行。

### 滚动

```js
this.scroll = ScrollHandle.new();                     // init() 里建
div().id("list").flex_1().min_h(0).overflow_y_scrollbar()
  .track_scroll(this.scroll)
  .children(rows)
// 代码里滚动到第 n 项
this.scroll.scroll_to_item(n);
```

虚拟列表用 `v_virtual_list` / `h_virtual_list`（`gpui-base`），容器必须有一条确定高度的 `flex_1()` 链，否则高度为 0、什么都不画。

### 键盘

```js
init(_props, cx) { this.h = cx.focus_handle(); }
// 元素上
div().id("x").track_focus(this.h).on_key_down((e, cx) => { /* … */ })
// 让它拿到键盘
this.h.focus();
```

---

## 5. 布局集成

布局是 `~/.config/herdr-app/layouts/<name>.json` 的树，节点类型有 `row` / `column` / `stack` / `block`。mod 挂在 `block` 节点的 `content` 上：

```json
{
  "id": "hello",
  "type": "block",
  "content": { "mod": "hello", "props": { "title": "你好" } }
}
```

`props` 里的东西，在 mod 里用 `props()` 读。同一个 mod 在不同 block 里给不同 `props`，就渲染出不同内容——这是官方 `sheet-side`（`part: "top" | "spaces" | "agents" | "foot"`）的做法。

### 常见节点属性

| 属性 | 含义 |
|---|---|
| `id` | 唯一 id，命令（`layout.toggle` / `layout.hide`）靠它定位 |
| `size` | `{"px": 240}` 固定像素，或 `{"weight": 2}` 分剩余空间 |
| `min` / `max` | 像素上下限 |
| `hidden` | 初始隐藏 |
| `padding` | `16` 或 `[上下, 左右]` |
| `background` / `border` / `radius` / `shadow` | 绘制 |
| `gap` / `divider` | row/column 专用 |
| `resizable` | row/column 是否可拖边界，默认 true |
| `corners` | `{"radii":[11,11,11,11],"outside":"chrome"}` 圆角 |
| `window_drag` | true 时拖这个节点会拖窗口 |

### 让 mod 出现在别处

```sh
# 作为独立标签页
herdr-app do tab.new --mod hello --props '{"title":"你好"}'

# 在当前 pane 右边分一份
herdr-app do pane.split '{"direction":"right","mod":"hello"}'

# 作为弹层
herdr-app do mod.open '{"name":"hello"}'
```

---

## 6. 事件、命令与状态

### 事件

```js
.on_click((event, cx) => { … })            // 左键点击
.on_mouse_down("left", (e, cx) => …)       // left/right/middle/back/forward
.on_hover((hovered, cx) => …)
.on_scroll_wheel((e, cx) => …)
.on_key_down((e, cx) => …)
.on_size_change((size, cx) => { this.size = size; cx.notify(); })   // 根节点上量尺寸
.on_window_mouse_move((e, cx) => …)        // 指针离开元素后仍跟随（拖拽用）
.on_window_mouse_up("left", (e, cx) => …)
.on_drop((event, cx) => { event.paths })   // 外部文件拖入，paths 是绝对路径
```

每个回调都自带一个 `cx`，**永远不要把外层的 `cx` 存起来复用**。改完状态要 `cx.notify()` 才会重绘。

### 调用宿主命令

```js
import { run } from "herdr";

run("tab.new", { name: "api", argv: ["claude"] });
run("pane.split", { direction: "right", mod: "hello" });
run("layout.toggle", { id: "hello" });   // 显示/隐藏某个布局节点
run("layout.hide", { id: "hello" });
run("space.select", { id: sp.id });
```

完整命令表：`herdr-app commands`。不确定参数就先查，别猜。

### 读宿主数据（实时，不要轮询）

```js
import { spaces, agents, terminals, panes, focused, layout, theme, settings, commands, machines } from "herdr";

spaces()      // 空间：id/name/folder/machine/active/tabs/branch
agents()      // 智能体：status/app/space/tab/pinned/focused/since
terminals()   // 全部终端
focused()     // 当前焦点：space/tab/pane/terminal/agent/cwd
layout()      // 当前布局树
theme()       // 主题色
settings()    // 用户设置（含 dark、ui_font_size、font_family、zoom）
```

这些函数返回值在宿主数据变化时会触发 `render` 重跑，**不需要自己定时器去拉**。

### 自己要跑命令 / 读文件

```js
import { exec, hc, readTextFile, writeTextFile, watchFolder, home, appHome } from "herdr";

const r = await exec("git", ["branch", "--show-current"], { cwd: p.folder, on: p.machine });
// r.stdout / r.stderr / r.exitCode
```

- `exec(cmd, args, {cwd, on, timeout})`：`timeout` 默认 30 秒，上限 10 分钟；超时或起不来会 reject。`on` 是机器名，远程就跑在远程。
- `hc(args)` 调 herdr-core，例如 `hc read t3`。
- `watchFolder(dir)` 返回一个 promise，带 `cancel()`。目录变化时 resolve。最多 64 个挂起的 watch；空闲的会被回收，所以每次开始 watch 时都重新加载一次数据。

### 状态分层

| 放哪 | 范围 | 适合 |
|---|---|---|
| 实例字段 `this.xxx` | 这一个副本 | 临时 UI 状态、缓存 |
| `props()` | 布局给的 | 配置：显示什么、哪个 part |
| `shared(key)` / `setShared(key, v)` | 所有 mod 可见，set 会让全部重绘 | 跨 mod 通信（比如"某模板刚被改了"） |
| `localStorage` | 同 mod + 同 props 的副本共享 | 记住用户偏好 |
| `nextCommand()` | 本 mod 的命令 | 命令面板 / `<mod>.<cmd>` |

```js
import { shared, setShared, nextCommand } from "herdr";

// 跨 mod 通信
setShared("hello.changed", { at: Date.now() });
const v = shared("hello.changed");

// 接自己的命令
cx.spawn(async (cx) => {
  for (;;) {
    const cmd = await nextCommand();   // 阻塞直到有人发命令
    if (cmd === "focus") this.h.focus();
    cx.notify();
  }
});
```

### 动画

**不要用定时器做动画。** mod 每重绘一次，整个窗口都重绘，`cx.timer.every(90, () => cx.notify())` 会真烧电池。用原生动画：

```js
div().frames(["⠋","⠙","⠹","⠸"], 90)      // 字符逐帧切换
svg("mods/x/spinner.svg").spin(900)          // 图标旋转
div().loop("opacity", { from: 0.4, to: 1, period: 1200 })
div().transition(...)                         // 变化过渡
```

定时器只留给数据（时钟、轮询），且轮询频率要匹配数据变化速度。窗口隐藏时该停：`window()?.visible` 为 false 就停；`window()` 在 `herdr-app check` 时是 null，所以要 `window()?.visible`。

---

## 7. 常见坑

1. **渲染期做副作用会抛错。** `cx.notify()` 在 render 里调用会抛 "notify while rendering"。要触发动作，用 `cx.spawn(async cx => { await cx.sleep(0); … })` 推到下一帧。
2. **热重载会重跑模块顶层代码。** 顶层不要写文件、起进程。副作用放 `init()`，并用 `if (checking()) return;` 挡住 `check` 期间。
3. **图标路径相对 app home，不是相对 mod 目录。** 是 `mods/<name>/icons/x.svg`，不是 `./icons/x.svg`。
4. **`cx` 不能跨回调复用。** 存下来的 `cx` 会指向已失效的那次渲染。
5. **同一个 `cx` 里 `await` 之后不要用旧的 `cx`。** `cx.spawn(async (cx) => …)` 的参数 `cx` 才是这次任务自己的。
6. **`init()` 里立刻 `focus()` 无效。** 要 `cx.spawn` + `await cx.sleep(0)` 之后再 focus。
7. **虚拟列表容器高度为 0 就什么都不画。** 需要一条 `flex_1()` 的高度链。
8. **坐标是窗口像素。** 和 `settings().zoom` 混算前要除掉。
9. **改颜色一律用 `theme()`。** 主题名是 `background`/`canvas`/`chrome`/`surface`/`popover`/`raised`/`hover`/`selected`/`border`/`input`/`foreground`/`muted`/`dim`/`accent`/`accent_foreground`/`solid`/`solid_foreground`/`selection`/`working`/`blocked`/`done`/`idle`/`unknown`/`ansi0..ansi15`。硬编码色值在浅色主题下会瞎。
10. **窗口隐藏后 mod 定时器还在跑。** `cx.timer` 不随可见性停。要省电自己判断 `window()?.visible`。
11. **官方 mod 会被覆盖。** 改之前先 `mod.clone`。
12. **布局改了不生效。** 布局文件在 app 内存里，改文件后要走 `herdr-app do layout.set --layout '<json>'`（`install.sh` 里就是这么做的）。

---

## 8. 调试

```sh
# 1. 加载并渲染一遍，报错给准确信息
herdr-app check ~/.config/herdr-app/mods/<name>

# 2. 看当前布局、焦点、overlay，以及 mod 的报错
herdr-app status

# 3. 截当前窗口画面（自己的渲染，不是屏幕截图）
herdr-app shot /tmp/mod.png
```

`check` 的行为：

- 会真的调用 `init()` 并渲染一次，所以 `init()` 里必须有 `if (checking()) return;` 这道闸。
- 共享状态从空开始，只在内存里，**不会动 `shared.json`**。
- `exec`、`hc`、`writeTextFile` 在 check 里仍然会执行（并给出警告），所以别在 `init()` 里写文件。
- 失败时退出码非 0，并打印确切错误。
- `link.js` 的 `handleLink` 导出会被静态校验，但不会执行模块。

调 mod 的循环：

```sh
herdr-app check ~/.config/herdr-app/mods/<name> && herdr-app status
```

保存文件 → 窗口自动热重载 → `herdr-app shot` 看画面。**没截图看过就别说"好了"。** 屏幕还正常不代表新代码生效（坏掉的保存会保留旧版本，只在 `status` 里报错）。

排查手册：`herdr-app --skill`（驱动窗口）、`hc --skill`（跑智能体）、`~/.config/herdr-app/AGENTS.md`（安装版完整说明）、`~/.config/herdr-app/herdr.d.ts`（宿主 API 类型）、`~/.config/herdr-app/gpui-kit.d.ts`（UI 组件全表）。

---

## 9. 三条最容易忘的规则

1. `render` 只描述 UI；副作用放 `init`、`close` 或事件回调。
2. 每个回调用自己那个 `cx`，改完状态 `cx.notify()`。
3. 颜色从 `theme()` 取，不写死。
