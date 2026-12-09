#!/usr/bin/env bash
# 验收：14 个常驻技能自研
source "$(dirname "${BASH_SOURCE[0]}")/_lib.sh"
cd "$ROOT" || exit 1
head2 "常驻技能"
WANT="code-review diagnosing-bugs tdd codebase-design domain-modeling writing-for-agents perfect-docs research prototype grilling grill-with-docs teach to-questionnaire triage"
MISS=0
for s in $WANT; do
  [ -f "skills/$s/SKILL.md" ] || { bad "缺 skills/$s/SKILL.md"; MISS=1; }
done
[ "$MISS" -eq 0 ] && ok "14 个技能齐全"
for f in skills/*/SKILL.md; do
  [ -f "$f" ] || continue
  head -5 "$f" | grep -q '^name: ' || bad "$f 缺 name"
  head -5 "$f" | grep -q '^description: ' || bad "$f 缺 description"
  L=$(wc -l < "$f" | tr -d ' ')
  [ "$L" -ge 25 ] || bad "$f 只有 $L 行（期望 >=25）"
done
ok "技能 frontmatter 与行数抽查完毕"
if grep -rlniE "$BRAND" skills/ >/dev/null 2>&1; then bad "技能里仍有上游品牌痕迹"; else ok "无上游品牌痕迹"; fi
finish "skills"
