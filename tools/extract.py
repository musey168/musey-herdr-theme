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
        src = open(path, encoding="utf-8").read()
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
    json.dump(out, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    total = sum(len(v) for v in out.values())
    print(f"{len(out)} 个文件, {total} 条候选字符串 -> {OUT}")
    for k, v in sorted(out.items(), key=lambda kv: -len(kv[1]))[:15]:
        print(f"  {len(v):5d}  {k}")


if __name__ == "__main__":
    main()
