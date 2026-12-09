#!/usr/bin/env python3
"""在 Herdr 自带的 sheet-tabs 顶栏里插入「模板」按钮。

为什么：Herdr 的「文件 / 变更」按钮由 sheet-tabs 自己画，自带样式和选中态；
模板面板是另一个 mod，单独做成顶栏块时图标大小、字号、边距都对不齐。
所以这里把模板按钮插进 sheet-tabs 自己的那一行，共用同一套画法。
应用升级会重解压内置 mod，跑 install.sh 时会重新打上这个补丁。
"""
import os
import re
import shutil
import sys

MOD = os.path.expanduser("~/.config/herdr-app/mods/sheet-tabs/main.js")
MARK = "// musey: templates panel button"

HELPER = '''    // musey: templates panel button — 与「文件 / 变更」同一个画法。
    const templateButton = () => {
      const node = findNode(layout(), "hc-templates-panel");
      const on = node && !node.hidden;
      return h_flex().id("panel-templates").h(28).px(9).gap(6).flex_none().items_center().rounded(7)
        .accessibility_label("模板").text_size(12.5).when(on, el => el.bg(t.selected)).text_color(on ? t.foreground : t.muted)
        .hover(s => s.bg(t.hover).text_color(t.foreground)).on_mouse_down("left", stop)
        .on_click(() => run("layout.toggle", { id: "hc-templates-panel" }))
        .child(image("mods/hc-templates/mark.svg").w(14).h(14)).child("模板");
    };
'''


def main() -> int:
    if not os.path.exists(MOD):
        print(f"找不到 {MOD}，跳过")
        return 0
    src = open(MOD, encoding="utf-8").read()
    if MARK in src:
        print("sheet-tabs：模板按钮已在")
        return 0
    backup = MOD + ".musey.bak"
    if not os.path.exists(backup):
        shutil.copy(MOD, backup)

    if "    const windowIcon = name =>" not in src:
        print("sheet-tabs：找不到插入点，未改动", file=sys.stderr)
        return 1
    src = src.replace("    const windowIcon = name =>", HELPER + "    const windowIcon = name =>", 1)

    pattern = re.compile(r'( *\.when\(panelIcons && enabled\.includes\("changes"\), el => el\.child\(panelButton\("changes",[^\n]*\)\)\n)')
    if not pattern.search(src):
        print("sheet-tabs：找不到「变更」按钮，未改动", file=sys.stderr)
        return 1
    src = pattern.sub(lambda m: m.group(1) + m.group(1)[:len(m.group(1)) - len(m.group(1).lstrip())] + ".child(templateButton())\n", src, count=1)

    open(MOD, "w", encoding="utf-8").write(src)
    print("sheet-tabs：已插入模板按钮")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
