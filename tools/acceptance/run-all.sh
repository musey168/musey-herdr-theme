#!/usr/bin/env bash
# 一次跑完全部验收。退出码 0 = 全过。
cd "$(dirname "${BASH_SOURCE[0]}")" || exit 1
ROOT="$(cd ../.. && pwd)"
RC=0
for s in check-repo.sh check-templates.sh check-skills.sh check-mods.sh check-musey.sh check-i18n.sh; do
  [ -f "$s" ] || continue
  printf '\n======== %s ========\n' "$s"
  bash "$s" || RC=1
done

# 行为断言：mods/*/*.test.js 全部走 node --test。以前只有人手动跑，CI 从来不跑。
printf '\n======== node --test ========\n'
TESTS=$(cd "$ROOT" && ls mods/*/*.test.js 2>/dev/null)
if [ -z "$TESTS" ]; then
  echo "  FAIL 一个 *.test.js 都没有"
  RC=1
else
  ( cd "$ROOT" && node --test $TESTS ) || RC=1
fi

printf '\n========================================\n'
[ "$RC" -eq 0 ] && echo "总体：全部通过" || echo "总体：有失败项"
exit $RC
