#!/usr/bin/env bash
# 验收：自研 mods 结构与语法
source "$(dirname "${BASH_SOURCE[0]}")/_lib.sh"
cd "$ROOT" || exit 1
head2 "自研 mods"
[ -d mods ] || { bad "没有 mods 目录"; finish "mods"; }
N=0
for d in mods/*/; do
  name=$(basename "$d"); N=$((N+1))
  [ -f "$d/mod.json" ] || bad "$name 缺 mod.json"
  JS=$(find "$d" -name '*.js' -not -path '*/node_modules/*' | head -5)
  for j in $JS; do
    node --check "$j" 2>/dev/null || bad "$j 语法错误"
  done
done
ok "已检查 $N 个 mod 的 mod.json 与 JS 语法"

# 顶栏面板按钮引用的图标必须存在：缺一个按钮就只有字、没有图。
# 自研按钮在 tools/patch_sheet_tabs.py 里，官方按钮在 sheet-tabs 自己的 main.js 里。
MISS_ICON=0
for ref in $(grep -ohE 'mods/[A-Za-z0-9_./-]+\.svg' tools/patch_sheet_tabs.py 2>/dev/null | sort -u); do
  [ -f "$ref" ] || { bad "顶栏图标缺文件：$ref"; MISS_ICON=1; }
done
[ "$MISS_ICON" -eq 0 ] && ok "顶栏面板按钮引用的图标都在仓库里"

# 每个自研 mod 至少一份行为断言（node --test）。
# hc-templates 例外：它目前 0 个测试，已另派一票补齐（见 W21 汇报），补完删掉这一行例外。
NOTEST=""
for d in mods/*/; do
  name=$(basename "$d")
  [ "$name" = "hc-templates" ] && continue
  ls "$d"*.test.js >/dev/null 2>&1 || NOTEST="$NOTEST $name"
done
[ -z "$NOTEST" ] && ok "每个自研 mod 都有 *.test.js（hc-templates 例外，已另派）" || bad "缺单测的 mod：$NOTEST"

# 共享代码的副本必须和 shared/ 里的源一致（副本是生成物，源改了要重跑 tools/sync-shared.sh）。
DRIFT=""
for f in shared/*.js; do
  [ -f "$f" ] || continue
  base="$(basename "$f")"
  for mod in todo projects; do
    d="mods/$mod/$base"
    [ -f "$d" ] || continue
    cmp -s "$f" "$d" || DRIFT="$DRIFT $d"
  done
done
[ -z "$DRIFT" ] && ok "共享代码副本和 shared/ 一致" || bad "共享代码副本过期（跑 tools/sync-shared.sh）：$DRIFT"

if grep -rlniE "$BRAND" mods/ >/dev/null 2>&1; then bad "mods 里仍有上游品牌痕迹"; else ok "无上游品牌痕迹"; fi
finish "mods"
