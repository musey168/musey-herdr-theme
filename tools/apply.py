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
# 界面文案里也有分号、「词:」这类写法，代码碎片只按强特征判
STRONG = re.compile(
    r"&&|\|\||===|\?\?|=>|\?\.|\bconst\b|\blet\b|\breturn\b|\bfunction\b|"
    r"\bthis\.|\.child\(|\bnull\b|\bundefined\b|\btrue\b|\bfalse\b"
)


def is_prose(s):
    """插值 ${...} 里的代码原样留着，只看它外面的文字算不算文案。"""
    if not re.search(r"[A-Za-z]", s):
        return False
    return not STRONG.search(re.sub(r"\$\{[^}]*\}", " ", s))


def load(part):
    zp = os.path.join(ZH_DIR, f"{part}.json")
    fp = os.path.join(FILE_DIR, f"{part}.json")
    if not os.path.exists(zp):
        return None, []
    zh = json.load(open(zp, encoding="utf-8"))
    files = json.load(open(fp, encoding="utf-8")) if os.path.exists(fp) else []
    return zh, files


def edited_copy(rel):
    """<mod>/x.js 的各个 <mod>-edited*/x.js 副本（用户在 app 里改过、实际加载的那份）。"""
    head, _, tail = rel.partition("/")
    if not tail:
        return []
    out = []
    for d in sorted(os.listdir(MODS)):
        if not d.startswith(head + "-edited"):
            continue
        path = os.path.join(MODS, d, tail)
        if os.path.exists(path):
            out.append(path)
    return out


def apply_file(path, zh):
    src = open(path, encoding="utf-8").read()
    hits = 0
    for en, cn in zh.items():
        if not cn or cn == en:
            continue
        if "\n" in en:
            continue
        if JUNK.search(en) and not is_prose(en):
            continue
        if re.fullmatch(r"[A-Za-z]+", en):
            # 单个英文词：全小写的多半是内部 id，跳过；大写开头的是界面文案
            if not en[0].isupper():
                continue
        elif re.fullmatch(r"[\w./#@\-]+\w", en) and (
            en[0].islower() or any(c in en for c in "./@_")
        ):
            # 路径/id 样子的跳过；但句末冒号的标签（Computer:）是文案，得放过
            continue
        if en.startswith(
            ("mods/", "${ASSETS}", "chevron-", "close-", "face-", "mi-", "ph-",
             "sol-", "sort-", "tab-slot-", "th-", "win-")
        ):
            continue
        # 源码里的字面量可能是双引号/单引号/反引号，三种都试
        # 带插值的只在反引号里找，免得改到同名的普通字符串
        for q in ("`",) if "${" in en else ('"', "'", "`"):
            old = q + en + q
            # 表里的 \n 是 JS 转义：先还原成真换行，再按 JS 规则写回
            esc = cn.replace("\\n", "\n").replace("\\", "\\\\")
            if q == '"':
                esc = esc.replace('"', '\\"')
            elif q == "'":
                esc = esc.replace("'", "\\'")
            esc = esc.replace("\n", "\\n")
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
            # Herdr 启动时会把内置 mod 的原位文件重解压回官方原版，用户改过的挪进 <mod>-edited*/ 历史副本，
            # 而实际加载的是原位（实测：原位是英文时界面就是英文）。所以原位必须写，
            # edited 副本也写一份兜底 —— app 再解压时历史副本还能当参照。
            paths = [os.path.join(MODS, rel)] + edited_copy(rel)
            if not any(os.path.exists(p) for p in paths):
                print(f"  缺失 {rel}")
                continue
            for path in paths:
                if not os.path.exists(path):
                    continue
                hits = apply_file(path, zh)
                total += hits
                if hits:
                    print(f"  {os.path.relpath(path, MODS)}: {hits} 处")
        for path in [p for rel in files for p in [os.path.join(MODS, rel)] + edited_copy(rel)]:
            if path.endswith(".js") and os.path.exists(path):
                r = subprocess.run(["node", "--check", path], capture_output=True)
                if r.returncode != 0:
                    print(f"  !! 语法错误 {path}\n{r.stderr.decode()[:400]}")
    print(f"共替换 {total} 处")


if __name__ == "__main__":
    main()
