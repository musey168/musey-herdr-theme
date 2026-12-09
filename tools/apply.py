#!/usr/bin/env python3
"""把 i18n/zh/<分区>.json 里的翻译写回 Herdr mod 的 JS 文件。

只替换「完整的字符串字面量」，避免误伤标识符。改完做语法校验。
"""
import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODS = os.path.expanduser("~/.config/herdr-app/mods")
ZH_DIR = os.path.join(ROOT, "i18n", "zh")
FILE_DIR = os.path.join(ROOT, "i18n", "files")

# 明显是代码/注释碎片、不是界面文案的，一律不替换
JUNK = re.compile(
    r"&&|\|\||===|\?\?|=>|\?\.|\bconst\b|\blet\b|\breturn\b|\bfunction\b|"
    r"\bthis\.|\.child\(|\bnull\b|\bundefined\b|\btrue\b|\bfalse\b|[{};]|"
    r",\s*\w+\s*:|\)\s*\.|=\s*[a-zA-Z_$]+\s*[,)]"
)


def load(part):
    zp = os.path.join(ZH_DIR, f"{part}.json")
    fp = os.path.join(FILE_DIR, f"{part}.json")
    if not os.path.exists(zp):
        return None, []
    zh = json.load(open(zp, encoding="utf-8"))
    files = json.load(open(fp, encoding="utf-8")) if os.path.exists(fp) else []
    return zh, files


def apply_file(path, zh):
    src = open(path, encoding="utf-8").read()
    hits = 0
    for en, cn in zh.items():
        if not cn or cn == en:
            continue
        if JUNK.search(en) or "\n" in en:
            continue
        if re.fullmatch(r"[A-Za-z]+", en):
            # 单个英文词：全小写的多半是内部 id，跳过；大写开头的是界面文案
            if not en[0].isupper():
                continue
        elif re.fullmatch(r"[\w./:#@\-]+", en):
            continue
        if en.startswith(
            ("mods/", "${ASSETS}", "chevron-", "close-", "face-", "mi-", "ph-",
             "sol-", "sort-", "tab-slot-", "th-", "win-")
        ):
            continue
        # 源码里的字面量可能是双引号/单引号/反引号，三种都试
        for q in ('"', "'", "`"):
            old = q + en + q
            esc = cn.replace("\\", "\\\\")
            if q == '"':
                esc = esc.replace('"', '\\"')
            elif q == "'":
                esc = esc.replace("'", "\\'")
            new = q + esc + q
            n = src.count(old)
            if n:
                src = src.replace(old, new)
                hits += n
                break
    if hits:
        open(path, "w", encoding="utf-8").write(src)
    return hits


def main():
    parts = sys.argv[1:] or sorted(
        os.path.splitext(f)[0] for f in os.listdir(ZH_DIR) if f.endswith(".json")
    )
    total = 0
    for part in parts:
        zh, files = load(part)
        if zh is None:
            print(f"跳过 {part}: 没有翻译文件")
            continue
        for rel in files:
            path = os.path.join(MODS, rel)
            if not os.path.exists(path):
                print(f"  缺失 {rel}")
                continue
            hits = apply_file(path, zh)
            total += hits
            if hits:
                print(f"  {rel}: {hits} 处")
        for path in [os.path.join(MODS, rel) for rel in files]:
            if path.endswith(".js") and os.path.exists(path):
                r = subprocess.run(["node", "--check", path], capture_output=True)
                if r.returncode != 0:
                    print(f"  !! 语法错误 {path}\n{r.stderr.decode()[:400]}")
    print(f"共替换 {total} 处")


if __name__ == "__main__":
    main()
