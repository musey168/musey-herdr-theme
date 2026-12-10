#!/usr/bin/env bash
# Check: the musey CLI (single dispatch path) and the prompt panel (no focus stealing).
#
# NOTE (same reason as bin/musey): macOS ships bash 3.2, and under zh_CN.UTF-8 bash
# drops one byte of every CJK literal in a script file. So every literal here stays
# ASCII; the Chinese lives in the docs, not in this file.
#
# Role templates were removed on 2026-12-10, so the catalog commands must be gone and
# the only dispatch path left (pi + trae-cn) must be checked instead.
source "$(dirname "${BASH_SOURCE[0]}")/_lib.sh"
cd "$ROOT" || exit 1
head2 "musey CLI"

MUSEY="$ROOT/bin/musey"
[ -x "$MUSEY" ] || { bad "bin/musey is not executable"; finish "musey"; }

# Help must still work and must document the only dispatch path left.
case "$("$MUSEY" help 2>&1)" in
  *"run <task>"*) ok "musey help documents 'run <task>'" ;;
  *) bad "musey help does not document 'run <task>'" ;;
esac

# The role catalog commands were removed on 2026-12-10: they must fail, not work.
if "$MUSEY" roles >/dev/null 2>&1; then
  bad "musey roles still works (role templates were removed)"
else
  ok "musey roles is gone"
fi
if "$MUSEY" templates >/dev/null 2>&1; then
  bad "musey templates still works (role templates were removed)"
else
  ok "musey templates is gone"
fi

# Dispatch must run pi with the trae-cn provider, never an exhausted one.
grep -q 'MODEL="trae-cn/deepseek-v4.1-flash-max"' "$MUSEY" \
  && ok "default model is pi + trae-cn/deepseek-v4.1-flash-max" \
  || bad "default model is not trae-cn/deepseek-v4.1-flash-max"
grep -q 'pi --model' "$MUSEY" && ok "dispatch spawns pi" || bad "dispatch does not spawn pi"
for banned in minimax-code minimax-cn codearts 'auto/' 'group/' 'codex --no-daemon'; do
  if grep -q -- "$banned" "$MUSEY"; then
    bad "bin/musey names a banned runtime/provider: $banned"
  else
    ok "no banned runtime/provider: $banned"
  fi
done
if grep -q 'have codex' "$MUSEY"; then
  bad "bin/musey still checks for codex as a required runtime"
else
  ok "codex is not a required runtime any more"
fi

# No role template folder is read any more.
if grep -q 'herdr-core/templates' "$MUSEY"; then
  bad "bin/musey still reads the role template folder"
else
  ok "bin/musey does not read the role template folder"
fi
if grep -q 'tpl_group' "$MUSEY"; then
  bad "bin/musey still has a hardcoded group table (tpl_group)"
else
  ok "bin/musey has no hardcoded group table"
fi

# The panel must not steal the focus: no switching tabs or spaces.
# (pane.focus in the prompt-insert path is what that click is for, not a steal.)
if grep -nE "run\(\s*['\"](tab|space)\.(select|next|prev)['\"]" mods/hc-templates/main.js; then
  bad "mods/hc-templates/main.js has a focus stealing call"
else
  ok "the panel has no tab/space switching focus steal"
fi

finish "musey"
