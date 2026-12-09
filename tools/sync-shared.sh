#!/usr/bin/env bash
# Copy shared/*.js into the mods that need it. Herdr forbids one mod importing another
# ("resolves outside the application directory"), so shared code is distributed by copy.
# The copies are build output: edit shared/, never mods/<name>/agent-log.js.
# Idempotent: a copy that is already identical is left alone. Works on bash 3.2.
set -euo pipefail
HERE="$(cd "$(dirname "$0")/.." && pwd)"
# mods that read an agent's session log
TARGETS="todo projects"
for f in "$HERE"/shared/*.js; do
  [ -f "$f" ] || continue
  base="$(basename "$f")"
  for mod in $TARGETS; do
    dir="$HERE/mods/$mod"
    [ -d "$dir" ] || continue
    if cmp -s "$f" "$dir/$base"; then continue; fi
    cp "$f" "$dir/$base"
    echo "  shared/$base -> mods/$mod/$base"
  done
done
exit 0
