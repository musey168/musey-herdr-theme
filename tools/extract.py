#!/usr/bin/env python3
"""从 Herdr mod 的 JS 里抽出用户可见的英文字符串，输出 JSON 待翻译。"""
import json
import os
import re
import sys

MODS = os.path.expanduser("~/.config/herdr-app/mods")
OUT = os.path.join(os.path.dirname(__file__), "..", "i18n", "raw.json")

# 只取单行字面量：JS 里带真实换行的引号字符串必是注释/模板里的代码碎片
STR = re.compile(
    r'"((?:[^"\\\n]|\\.)*)"'
    r"|'((?:[^'\\\n]|\\.)*)'"
    r"|`([^`\\\n]{0,160})`"
)
# 组件式调用：SectionHeader("Agents")、Button("x", "保存") 这种
UI_CALL = re.compile(r"\b[A-Z][A-Za-z0-9_]{2,}\(")
# 出现在这些位置上的字符串，基本都是给人看的
UI_CTX = re.compile(
    r"(\.child\(|\.text\(|\btext\(|\blabel\(|\bbutton\(|\biconButton\(|\bpill\(|"
    r"\bTitle\(|\bText\(|\bhint\(|\btooltip\(|\bmodal\(|\bmenuItem\(|"
    r"label\s*:|title\s*:|tooltip\s*:|placeholder\s*:|desc\s*:|message\s*:"
    r"|header\s*:|caption\s*:|subtitle\s*:|empty\s*:|name\s*:|summary\s*:"
    r"|body\s*:|confirmText|cancelText|okText|action\s*:|text\s*:|hint\s*:"
    r"|prompt\s*:|text\s*=|label\s*=|title\s*=)"
)


def strip_comments(src):
    """去掉 // 和 /* */ 注释，保留字符串里的同形字符。

    不去注释会把 // A space's checkout: "main" (a repo 这类英文注释当界面文案抽出来。
    """
    out = []
    i, n, quote = 0, len(src), None
    while i < n:
        c = src[i]
        if quote:
            out.append(c)
            if c == "\\" and i + 1 < n:
                out.append(src[i + 1])
                i += 2
                continue
            if c == quote:
                quote = None
            i += 1
            continue
        if c in "\"'`":
            quote = c
            out.append(c)
            i += 1
            continue
        if c == "/" and i + 1 < n and src[i + 1] == "/":
            while i < n and src[i] != "\n":
                i += 1
            continue
        if c == "/" and i + 1 < n and src[i + 1] == "*":
            i += 2
            while i + 1 < n and not (src[i] == "*" and src[i + 1] == "/"):
                i += 1
            i += 2
            continue
        out.append(c)
        i += 1
    return "".join(out)


def walk_js():
    for mod in sorted(os.listdir(MODS)):
        mdir = os.path.join(MODS, mod)
        if not os.path.isdir(mdir):
            continue
        for root, _dirs, files in os.walk(mdir):
            for f in files:
                if f.endswith(".js"):
                    yield mod, os.path.join(root, f)


def main():
    out = {}
    for mod, path in walk_js():
        try:
            with open(path, encoding="utf-8") as f:
                src = strip_comments(f.read())
        except OSError as exc:
            print(f"  跳过 {path}: {exc}", file=sys.stderr)
            continue
        rel = os.path.relpath(path, MODS)
        found = []
        for m in STR.finditer(src):
            val = m.group(1) or m.group(2) or m.group(3) or ""
            if not val.strip():
                continue
            if not re.search(r"[A-Za-z]", val):
                continue
            before = src[max(0, m.start() - 200) : m.start()]
            if not UI_CTX.search(before) and not UI_CALL.search(before):
                continue
            if val not in found:
                found.append(val)
        if found:
            out[rel] = found
    try:
        with open(OUT, "w", encoding="utf-8") as f:
            json.dump(out, f, ensure_ascii=False, indent=1)
    except OSError as exc:
        sys.exit(f"写不了 {OUT}：{exc}")
    total = sum(len(v) for v in out.values())
    print(f"{len(out)} 个文件, {total} 条候选字符串 -> {OUT}")
    for k, v in sorted(out.items(), key=lambda kv: -len(kv[1]))[:15]:
        print(f"  {len(v):5d}  {k}")


if __name__ == "__main__":
    main()
