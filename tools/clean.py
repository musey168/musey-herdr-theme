#!/usr/bin/env python3
"""过滤掉代码碎片，保留真正给人看的界面文案。"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JUNK = re.compile(
    r"&&|\|\||===|\?\?|=>|\?\.|\bconst\b|\blet\b|\breturn\b|\bfunction\b|"
    r"\bthis\.|\.child\(|\bnull\b|\bundefined\b|\btrue\b|\bfalse\b|[{};]|"
    r",\s*\w+\s*:|\)\s*\.|=\s*[a-zA-Z_$]+\s*[,)]"
)
PREFIX = ("mods/", "${ASSETS}", "chevron-", "close-", "face-", "mi-", "ph-",
          "sol-", "sort-", "tab-slot-", "th-", "win-")


def is_junk(s):
    if JUNK.search(s) or "\n" in s:
        return True
    if s.startswith(PREFIX):
        return True
    # 单个词：小写当标识符跳过，大写当界面文案保留
    if re.fullmatch(r"[A-Za-z]+", s):
        return not s[0].isupper()
    if re.fullmatch(r"[\w./:#@\-]+", s):
        return True
    return False


def main():
    raw = json.load(open(os.path.join(ROOT, "i18n", "raw.json"), encoding="utf-8"))
    clean = {}
    for f, v in raw.items():
        keep = [s for s in v if not is_junk(s)]
        if keep:
            clean[f] = keep
    json.dump(clean, open(os.path.join(ROOT, "i18n", "clean.json"), "w",
                 encoding="utf-8"), ensure_ascii=False, indent=1)
    allset = {s for v in clean.values() for s in v}
    print(f"文件 {len(clean)}, 唯一字符串 {len(allset)}")
    if len(sys.argv) > 1:
        part = sys.argv[1]
        files = json.load(open(os.path.join(ROOT, f"i18n/files/{part}.json"),
                               encoding="utf-8"))
        strs = sorted({s for f in files for s in clean.get(f, [])})
        json.dump(strs, open(os.path.join(ROOT, f"i18n/zh/{part}.src.json"), "w",
                             encoding="utf-8"), ensure_ascii=False, indent=1)
        print(f"{part}: {len(files)} 文件 {len(strs)} 条")


if __name__ == "__main__":
    main()
