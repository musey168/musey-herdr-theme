#!/usr/bin/env python3
"""把顶栏改成 Musey 的那一排：文件 / 待办 / 目标 / 模板，图标同一套彩色卡片。

为什么合成一个脚本：这一排按钮全在同一个官方文件
~/.config/herdr-app/mods/sheet-tabs/main.js 里。以前拆成四个脚本（顶栏按钮、面板图标、
模板按钮、待办按钮），各自读一遍文件、各自正则替换、各自备份；锚点错一个就装一半
（N15 踩过）。现在一次读 → 顺序改 → 一次写回 → 一次 herdr-app check。

改的四件事，按顺序：
  1. 顶栏按钮：去掉官方的「变更」，以及已下线的自研「项目」按钮。
  2. 面板图标：官方 panelButton 的 svg() 换成 image()，图标换成同一套彩色卡片；
     顺带把「模板」按钮的取图路径换到我们自己的图标。
  3. 模板按钮：在「文件」后面插「模板」。
  4. 待办按钮：在「文件」后面插「待办」（选中 panel-body 栈里的 todo 块）。

锚点只用「文件」按钮：它是官方自带的，永远在。「变更」会被本脚本第 1 步删掉，拿它当
锚点会让下一次安装找不到目标而中断。

幂等：连跑两次，第二次零改动（每条改动都认自己的标记，改过就跳过）。
备份：每个被改的文件只留一份 .musey.bak，已经有了就不再覆盖。
应用升级会重解压内置 mod，跑 ./install.sh 会重新打上。
"""
import os
import re
import shutil
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODS = os.environ.get("HERDR_MODS") or os.path.expanduser("~/.config/herdr-app/mods")
MOD = os.path.join(MODS, "sheet-tabs", "main.js")

MARK = "// musey: sheet-tabs patches"
MARK_TEMPLATE = "// musey: templates panel button"
MARK_TODO = "// musey: todo panel button"

TEMPLATE_HELPER = '''    // musey: templates panel button — 与「文件」同一个画法。
    const templateButton = () => {
      const node = findNode(layout(), "hc-templates-panel");
      const on = node && !node.hidden;
      return h_flex().id("panel-templates").h(28).px(9).gap(6).flex_none().items_center().rounded(7)
        .accessibility_label("模板").text_size(12.5).when(on, el => el.bg(t.selected)).text_color(on ? t.foreground : t.muted)
        .hover(s => s.bg(t.hover).text_color(t.foreground)).on_mouse_down("left", stop)
        .on_click(() => run("layout.toggle", { id: "hc-templates-panel" }))
        .child(image("mods/todo/panel-icons/templates.svg").w(14).h(14)).child("模板");
    };
'''

TODO_HELPER = '''    // musey: todo panel button — 与「文件」同一个画法，选中 panel-body 栈里的 todo 块。
    const todoButton = () => {
      const on = panel && !panel.hidden && body?.active === "todo";
      return h_flex().id("panel-todo").h(28).px(9).gap(6).flex_none().items_center().rounded(7)
        .accessibility_label("待办").when(!panelLabels, el => el.tooltip("待办"))
        .text_size(12.5).when(on, el => el.bg(t.selected)).text_color(on ? t.foreground : t.muted)
        .hover(s => s.bg(t.hover)).on_mouse_down("left", stop)
        .on_click((_e, cx) => this.choosePanel(space, on ? null : "todo", cx))
        .child(image("mods/todo/todo.svg").w(14).h(14)).when(panelLabels, el => el.child("待办"));
    };
'''

HELPER_ANCHOR = "    const windowIcon = name =>"

# 按钮按这个顺序接在「文件」后面。
BUTTONS = [
    ("todo", '        .child(todoButton())\n'),
    ("template", '        .child(templateButton())\n'),
]

FILES_LINE = re.compile(r'( *\.when\(panelIcons && enabled\.includes\("files"\)[^\n]*\)\n)')
CHANGES_LINE = re.compile(r' *\.when\(panelIcons && enabled\.includes\("changes"\)[^\n]*\)\n')
# 已下线的自研按钮：装过旧版的机器上还留着那一行，这次一并摘掉。
GONE_BUTTON_LINE = re.compile(r' *\.child\(panelButton\("(projects|goals)"[^\n]*\)\n')

ICON_FROM = ".child(svg(icon).size(14))"
ICON_TO = ".child(image(icon).w(14).h(14))"

TEMPLATE_ICON_FROM = '"mods/hc-templates/mark.svg"'
TEMPLATE_ICON_TO = '"mods/todo/panel-icons/templates.svg"'

# 顶栏图标：仓库里的替换件 -> <mod>/<文件>。官方「变更」按钮已删，它的图标不再需要。
ICONS = [
    (os.path.join(ROOT, "tools", "panel-icons", "files.svg"), "files", "file.svg"),
    (os.path.join(ROOT, "mods", "todo", "todo.svg"), "todo", "todo.svg"),
]


def listdir(path):
    """os.listdir 但不抛：目录不在就当成空。"""
    try:
        return sorted(os.listdir(path))
    except OSError:
        return []


def edited_copies(name):
    """<mod>-edited*/<name> 的各个副本（app 把用户改过的内置 mod 挪到那里）。"""
    out = []
    for d in listdir(MODS):
        if not d.startswith("sheet-tabs-edited"):
            continue
        path = os.path.join(MODS, d, name)
        if os.path.exists(path):
            out.append(path)
    return out


def patch(src):
    """打上四件事，返回 (新内容, 改了哪些事)。没有改动时列表为空。"""
    done = []

    # 1. 顶栏按钮：官方「变更」下线。
    src, n = CHANGES_LINE.subn("", src)
    if n:
        done.append("去掉官方「变更」按钮")
    src, n = GONE_BUTTON_LINE.subn("", src)
    if n:
        done.append("去掉已下线的「项目」「目标」按钮")

    # 2 + 4 的准备：两个按钮的 helper，插在 windowIcon 前面（稳定锚点）。
    for mark, helper in (
        (MARK_TEMPLATE, TEMPLATE_HELPER),
        (MARK_TODO, TODO_HELPER),
    ):
        if mark in src:
            continue
        if HELPER_ANCHOR not in src:
            raise SystemExit("sheet-tabs: 找不到 windowIcon 插入点，未改动")
        src = src.replace(HELPER_ANCHOR, helper + HELPER_ANCHOR, 1)

    # 2 + 4：按钮调用接在「文件」后面，顺序固定，缺哪个补哪个。
    missing = [(key, call) for key, call in BUTTONS if call.strip() not in src]
    if missing:
        m = FILES_LINE.search(src)
        if not m:
            raise SystemExit("sheet-tabs: 找不到「文件」按钮，未改动")
        indent = m.group(1)[: len(m.group(1)) - len(m.group(1).lstrip())]
        add = "".join(call for _key, call in missing)
        if MARK not in src:
            add += indent + MARK + "\n"
        src = src.replace(m.group(1), m.group(1) + add, 1)
        done.append("顶栏加 " + " / ".join(key for key, _ in missing))

    # 2. 面板图标：svg() 按文字颜色上色，换成 image() 才显示彩色卡片。
    if ICON_FROM in src:
        src = src.replace(ICON_FROM, ICON_TO, 1)
        done.append("panelButton 图标改 image()")
    if TEMPLATE_ICON_FROM in src:
        src = src.replace(TEMPLATE_ICON_FROM, TEMPLATE_ICON_TO, 1)
        done.append("模板按钮换自己的图标")
    return src, done


def same_file(a, b):
    try:
        with open(a, "rb") as fa, open(b, "rb") as fb:
            return fa.read() == fb.read()
    except OSError:
        return False


def copy_icons():
    """顶栏图标文件写进官方 mod 与它的各个副本。"""
    wrote = []
    for src, mod, name in ICONS:
        if not os.path.exists(src):
            print(f"  缺少图标源 {src}，跳过", file=sys.stderr)
            continue
        for path in [os.path.join(MODS, mod, name)] + edited_copies_for(mod, name):
            if not os.path.exists(path):
                continue
            if same_file(src, path):
                continue
            shutil.copyfile(src, path)
            wrote.append(os.path.relpath(path, MODS))
    return wrote


def edited_copies_for(mod, name):
    out = []
    for d in listdir(MODS):
        if not d.startswith(mod + "-edited"):
            continue
        path = os.path.join(MODS, d, name)
        if os.path.exists(path):
            out.append(path)
    return out


def check():
    """改完让 app 自己过一遍语法与接口。"""
    exe = shutil.which("herdr-app")
    if not exe:
        print("  没有 herdr-app，跳过 check")
        return 0
    r = subprocess.run([exe, "check", os.path.join(MODS, "sheet-tabs")],
                       capture_output=True, text=True)
    out = (r.stdout + r.stderr).strip()
    if out:
        print("  " + out.replace("\n", "\n  "))
    return r.returncode


def main() -> int:
    if not os.path.exists(MOD):
        print(f"找不到 {MOD}，跳过")
        return 0
    rc = 0
    changed = 0
    for path in [MOD] + edited_copies("main.js"):
        try:
            with open(path, encoding="utf-8") as f:
                src = f.read()
            new, done = patch(src)
            if not done and new == src:
                continue
            backup = path + ".musey.bak"
            if not os.path.exists(backup):
                shutil.copy(path, backup)
            with open(path, "w", encoding="utf-8") as f:
                f.write(new)
        except OSError as e:
            print(f"  {os.path.relpath(path, MODS)}: 读写出错，跳过：{e}", file=sys.stderr)
            rc = 1
            continue
        changed += 1
        print(f"  {os.path.relpath(path, MODS)}: " + "、".join(done))
    for rel in copy_icons():
        print(f"  {rel}: 已换图标")
    if not changed:
        print("sheet-tabs: 顶栏已是 Musey 的那一排，零改动")
    rc = check()
    return rc


if __name__ == "__main__":
    raise SystemExit(main())
