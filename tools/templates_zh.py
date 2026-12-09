#!/usr/bin/env python3
"""给 ~/.config/herdr-core/templates/*.md 的 frontmatter 换成中文描述。

模板正文（角色指令）保持英文，那是给 agent 看的；只改列表里显示的描述。
"""
import json
import os
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
TPL = pathlib.Path(os.path.expanduser("~/.config/herdr-core/templates"))
OVERLAY = ROOT / "i18n" / "templates_zh.json"


def main():
    if not TPL.is_dir():
        sys.exit(f"找不到模板目录 {TPL}")
    zh = json.load(open(OVERLAY, encoding="utf-8"))
    n = 0
    for f in sorted(TPL.glob("*.md")):
        text = f.read_text(encoding="utf-8")
        m = re.match(r"^---\n(.*?)\n---\n?", text, re.S)
        if not m:
            continue
        fm, body = m.group(1), text[m.end():]
        nm = re.search(r"^name:\s*(.+)$", fm, re.M)
        if not nm:
            continue
        name = nm.group(1).strip().strip('"')
        desc = zh.get(name)
        if not desc:
            continue
        if re.search(r"^description:\s*(.+)$", fm, re.M):
            fm2 = re.sub(r"^description:\s*.+$", "description: " + desc, fm, count=1, flags=re.M)
        else:
            fm2 = fm + "\ndescription: " + desc
        f.write_text("---\n" + fm2 + "\n---\n" + body, encoding="utf-8")
        n += 1
    print(f"已汉化 {n} 个模板描述")


if __name__ == "__main__":
    main()
