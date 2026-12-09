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
if grep -rlniE "$BRAND" mods/ >/dev/null 2>&1; then bad "mods 里仍有上游品牌痕迹"; else ok "无上游品牌痕迹"; fi
finish "mods"
