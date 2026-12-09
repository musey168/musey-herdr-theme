#!/usr/bin/env bash
# 验收：仓库形象与去品牌化
source "$(dirname "${BASH_SOURCE[0]}")/_lib.sh"
cd "$ROOT" || exit 1
head2 "仓库形象"
[ -f LICENSE ] && grep -q 'MIT License' LICENSE && ok "MIT 协议存在" || bad "缺 MIT LICENSE"
grep -q 'Copyright (c) 2026 Musey' LICENSE && ok "署名 Musey" || bad "LICENSE 未署名 Musey"
[ -d vendor ] && bad "vendor 目录还在" || ok "无上游源码目录"
# 品牌扫描只覆盖产品与代码面；docs/ 里的调研文档允许点名调研对象
for f in README.md LICENSE install.sh; do
  [ -f "$f" ] || continue
  grep -qniE "$BRAND" "$f" && bad "$f 有上游品牌痕迹"
done
for d in layouts mods templates skills i18n tools bin; do
  [ "$d" = tools ] && continue   # tools/_lib.sh 自带品牌正则，扫描时跳过
  [ -d "$d" ] || continue
  grep -rqiE "$BRAND" "$d" && bad "$d/ 有上游品牌痕迹"
done
ok "README 与代码面无上游品牌痕迹"
grep -q 'musey-herdr-theme' README.md && ok "README 含主题名" || bad "README 缺主题名"
[ -f docs/assets/logo.svg ] && ok "logo 存在" || bad "缺 logo"
grep -q 'mermaid' README.md && ok "README 含架构图" || bad "README 缺架构图"
L=$(ls layouts/*.json 2>/dev/null | wc -l | tr -d ' ')
[ "$L" -eq 1 ] && ok "仓库只有一个布局文件" || bad "仓库有 $L 个布局文件（期望 1）"
finish "repo"
