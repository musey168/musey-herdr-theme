#!/usr/bin/env bash
# 一次跑完全部验收。退出码 0 = 全过。
cd "$(dirname "${BASH_SOURCE[0]}")" || exit 1
RC=0
for s in check-repo.sh check-templates.sh check-skills.sh check-mods.sh check-i18n.sh; do
  [ -f "$s" ] || continue
  printf '\n======== %s ========\n' "$s"
  bash "$s" || RC=1
done
printf '\n========================================\n'
[ "$RC" -eq 0 ] && echo "总体：全部通过" || echo "总体：有失败项"
exit $RC
