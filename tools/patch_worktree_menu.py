#!/usr/bin/env python3
"""把官方「新建 worktree…」「打开 worktree…」入口下线。

为什么：官方入口走官方 worktree mod，写 ~/.herdr/worktrees/；自研左栏
(mods/worktrees) 写 Desktop/<repo>-wt-<branch>。两个入口落在不同目录，互相看不见，
于是同一件事有两套做法。总管裁决：官方入口下线，只保留自研左栏。

2026-12-10 用户指令删除左栏「工作区」面板，自研那侧也没了，官方入口同样不再需要 ——
这个脚本从「只留自研」变成「两个入口都不给点」，措辞同步改掉，免得下一个人
以为还留着一个自研面板。

断的是入口，不是能力：官方 mods/worktree 目录不动（app 升级会重解压恢复，删了白删），
这里只删菜单里那两行，所以点不到了。

幂等：两行都认自己的文本，已经不在就跳过。
备份：每个被改的文件只留一份 .musey.bak。
"""
import os
import re
import shutil

MODS = os.environ.get("HERDR_MODS") or os.path.expanduser("~/.config/herdr-app/mods")

# (mod 名, 要删的行的人话名字, 正则)
TARGETS = [
    (
        "new-menu",
        "新建/打开 worktree…",
        # 两行都以 this.row("worktree... 开头，整行删掉（行尾是 `);`，所以不要求收尾括号）
        re.compile(r' *\.child\(this\.row\("worktree(?:-open)?",[^\n]*\n'),
    ),
    (
        "menu",
        "新建/打开 worktree",
        # 空间菜单里那两个 worktree 项的展开式
        re.compile(r' *\.\.\.\(git \? \[\["[^"]*worktree"[^\n]*\n'),
    ),
]


def edited_copies(mod, name):
    """<mod>-edited*/<name> 的各个副本（app 把用户改过的内置 mod 挪到那里）。"""
    out = []
    if not os.path.isdir(MODS):
        return out
    try:
        names = sorted(os.listdir(MODS))
    except OSError:
        return out
    for d in names:
        if not d.startswith(mod + "-edited"):
            continue
        path = os.path.join(MODS, d, name)
        if os.path.exists(path):
            out.append(path)
    return out


def main() -> int:
    if not os.path.isdir(MODS):
        print(f"找不到 {MODS}，跳过")
        return 0
    for mod, label, pattern in TARGETS:
        base = os.path.join(MODS, mod, "main.js")
        if not os.path.exists(base):
            print(f"  {mod}: 没装，跳过")
            continue
        for path in [base] + edited_copies(mod, "main.js"):
            try:
                with open(path, encoding="utf-8") as f:
                    src = f.read()
            except OSError as e:
                print(f"  {path}: 读不出来，跳过：{e}")
                continue
            new, n = pattern.subn("", src)
            if not n:
                continue
            backup = path + ".musey.bak"
            try:
                if not os.path.exists(backup):
                    shutil.copy(path, backup)
                with open(path, "w", encoding="utf-8") as f:
                    f.write(new)
            except OSError as e:
                print(f"  {path}: 写不回去：{e}")
                continue
            print(f"  {os.path.relpath(path, MODS)}: 已删 {n} 行{label}入口")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
