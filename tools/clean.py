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
# 界面文案里不会只有这些：转义序列、字体名、字体族、路径、命令行
CODE = re.compile(
    r"^(?:\\[ntr]|\\u[0-9a-fA-F]{4}|[\w.-]*/.*|~[\w./-]*|"
    r"(?:claude|git|npm|hc|pi|ls|lsof|sudo|mkdir|musey)\s+.*)$"
)
FONTS = {"Arial", "Menlo", "JetBrains Mono", "Pixelated MS Sans Serif",
         "PxPlus IBM VGA 8x16"}


def is_junk(s):
    # 先把插值抹掉：代码在 ${...} 里，外面的文字才是给人看的
    text = re.sub(r"\$\{[^}]*\}", " ", s)
    if "\n" in s:
        return True
    # 一句话：两个以上英文词、无代码符号、且不是路径/id
    # （路径抹掉插值后也会剩几个词，如 ${ASSETS}/icons/check.svg，要排除）
    if (len(re.findall(r"[A-Za-z]{2,}", text)) >= 2
            and not re.search(r"[(){}\[\]=<>$&/\\@]", text)
            and not re.fullmatch(r"[\w.\- ]+", text)
            and not re.fullmatch(r"[\w.]+:[\w.]+", text)
            and not re.match(r"^[\w-]+\s+[\w-]+:", text)):
        return False
    if JUNK.search(s):
        return True
    if s.startswith(PREFIX):
        return True
    if s in FONTS or CODE.match(s):
        return True
    # 正则替换片段（如 ‘'’‚‛]/g, "$&$&") + "）不是文案
    if re.search(r"\$&|\]/[gimsuy]*", s):
        return True
    # 单字母：git 状态码（A/D/M/U）、花色、字母表都用它，不是界面文案
    if re.fullmatch(r"[A-Za-z]", s):
        return True
    # 占位符（user@host）、git 引用（HEAD:.gitmodules）不是文案
    if re.fullmatch(r"[\w.@:/]+|\.?[A-Za-z0-9.]+:[\w.]+[\w.]*", s):
        return True
    # 内部报错（desktop status: not a status: ...）直接进日志，不给人看
    if re.match(r"^[\w-]+\s+[\w-]+:", s):
        return True
    # 字母表这类纯大写串不是文案
    if re.fullmatch(r"[A-Z]+", s):
        return True
    # 单个词：小写当标识符跳过，大写当界面文案保留
    if re.fullmatch(r"[A-Za-z]+", s):
        return not s[0].isupper()
    if re.fullmatch(r"[\w./:#@\-]+", s):
        return True
    return False


def read_json(path):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError) as exc:
        sys.exit(f"读不了 {path}：{exc}")


def write_json(path, data):
    try:
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=1)
    except OSError as exc:
        sys.exit(f"写不了 {path}：{exc}")


def main():
    raw = read_json(os.path.join(ROOT, "i18n", "raw.json"))
    clean = {}
    for f, v in raw.items():
        keep = [s for s in v if not is_junk(s)]
        if keep:
            clean[f] = keep
    write_json(os.path.join(ROOT, "i18n", "clean.json"), clean)
    allset = {s for v in clean.values() for s in v}
    print(f"文件 {len(clean)}, 唯一字符串 {len(allset)}")
    if len(sys.argv) > 1:
        part = sys.argv[1]
        files = read_json(os.path.join(ROOT, f"i18n/files/{part}.json"))
        # 已回写的译文也算处理过了：apply.py 把源码改成中文后，重抽会把这些中文
        # 串当成新候选，不减掉就会永远显示“未译”。
        zh = read_json(os.path.join(ROOT, f"i18n/zh/{part}.json"))
        done = set(zh) | set(zh.values())
        # 源码里本来就写死的中文不是待译项（如 hc-templates 的占位符）
        cjk = re.compile(r"[\u4e00-\u9fff]")
        strs = sorted({s for f in files for s in clean.get(f, [])
                       if s not in done and not cjk.search(s)})
        write_json(os.path.join(ROOT, f"i18n/zh/{part}.src.json"), strs)
        print(f"{part}: {len(files)} 文件 {len(strs)} 条")


if __name__ == "__main__":
    main()
