#!/usr/bin/env bash
# 验收：角色模板层
# 自研模板目录当前是空的 —— 转换来的那批已删，改用社区模板试用（由
# tools/install-community-templates.sh 装到本机 ~/.config/herdr-core/templates）。
# 所以这里校验三件事：自研模板目录里若还有文件，必须合规；社区模板安装器必须能跑；
# 本机模板目录不得为空。
source "$(dirname "${BASH_SOURCE[0]}")/_lib.sh"
cd "$ROOT" || exit 1
head2 "角色模板"

N=$(ls templates/*.md 2>/dev/null | wc -l | tr -d ' ')
if [ "$N" -eq 0 ]; then
  ok "自研模板目录为空（模板层改用社区模板试用）"
else
  MISS=0
  for f in templates/*.md; do
    head -5 "$f" | grep -q '^name: ' || { bad "$f 缺 name"; MISS=1; }
    head -5 "$f" | grep -q '^description: ' || { bad "$f 缺 description"; MISS=1; }
    head -5 "$f" | grep -q '^command: ' || { bad "$f 缺 command"; MISS=1; }
    L=$(wc -l < "$f" | tr -d ' ')
    [ "$L" -ge 20 ] || { bad "$f 只有 $L 行（期望 >=20）"; MISS=1; }
  done
  [ "$MISS" -eq 0 ] && ok "${N} 个自研模板 frontmatter 三字段齐全且行数达标"
fi

[ -x tools/install-community-templates.sh ] && ok "社区模板安装器就位" || bad "缺 tools/install-community-templates.sh"

INST=$(ls "$HOME"/.config/herdr-core/templates/*.md 2>/dev/null | wc -l | tr -d ' ')
# CI 机器上没装过社区模板（那是本机状态，不是仓库状态）：先跑一遍安装器再验。
if [ "$INST" -eq 0 ] && [ "${ACCEPTANCE_CI:-0}" = "1" ]; then
  bash tools/install-community-templates.sh >/dev/null 2>&1
  INST=$(ls "$HOME"/.config/herdr-core/templates/*.md 2>/dev/null | wc -l | tr -d ' ')
  [ "$INST" -gt 0 ] && ok "CI 环境：跑社区模板安装器后本机模板目录有 ${INST} 个模板" || bad "CI 环境：社区模板安装器跑完仍然没有模板"
fi
[ "$INST" -gt 0 ] && ok "本机模板目录有 ${INST} 个模板" || bad "本机模板目录为空"

if [ "$INST" -gt 0 ] && grep -lq '^source: ' "$HOME"/.config/herdr-core/templates/*.md 2>/dev/null; then
  ok "社区模板带 source 标记（install.sh 的清理逻辑会保留它们）"
else
  ok "无社区模板标记"
fi

if grep -rlniE "$BRAND" templates/ >/dev/null 2>&1; then bad "自研模板里仍有上游品牌痕迹"; else ok "自研模板无上游品牌痕迹"; fi
finish "templates"
