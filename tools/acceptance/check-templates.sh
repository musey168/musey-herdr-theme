#!/usr/bin/env bash
# 验收：34 个角色模板自研重写
source "$(dirname "${BASH_SOURCE[0]}")/_lib.sh"
cd "$ROOT" || exit 1
head2 "角色模板"
N=$(ls templates/*.md 2>/dev/null | wc -l | tr -d ' ')
[ "$N" -ge 30 ] && ok "模板数量 ${N}（>=30）" || bad "模板数量 ${N}（期望 >=30）"
[ -f templates/setup-matt-pocock-skills.md ] && bad "仍有上游命名的模板" || ok "上游命名模板已移除"
[ -f templates/setup-project-workflow.md ] && ok "setup-project-workflow 已改名到位" || bad "缺 setup-project-workflow"
MISS=0
for f in templates/*.md; do
  head -5 "$f" | grep -q '^name: ' || { bad "$f 缺 name"; MISS=1; }
  head -5 "$f" | grep -q '^description: ' || { bad "$f 缺 description"; MISS=1; }
  head -5 "$f" | grep -q '^command: ' || { bad "$f 缺 command"; MISS=1; }
  L=$(wc -l < "$f" | tr -d ' ')
  [ "$L" -ge 20 ] || { bad "$f 只有 $L 行（期望 >=20）"; MISS=1; }
done
[ "$MISS" -eq 0 ] && ok "全部模板 frontmatter 三字段齐全且行数达标"
if grep -rlniE "$BRAND" templates/ >/dev/null 2>&1; then bad "模板里仍有上游品牌痕迹"; else ok "无上游品牌痕迹"; fi
finish "templates"
