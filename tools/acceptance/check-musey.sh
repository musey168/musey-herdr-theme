#!/usr/bin/env bash
# Check: the musey CLI (role catalog) and the downgraded panel (no focus stealing).
#
# NOTE (same reason as bin/musey): macOS ships bash 3.2, and under zh_CN.UTF-8 bash
# drops one byte of every CJK literal in a script file. So every literal here stays
# ASCII; the Chinese lives in the docs, not in this file.
#
# Three layers of assertions:
#   1) probe template: a temp folder with one fake template, so the JSON contract is
#      checked even where no role template is installed (CI).
#   2) real folder: when this machine has role templates, run the same checks against
#      them, including that every command points at a runtime that really exists.
#   3) static checks: no focus stealing call in the panel, no hardcoded group table.
source "$(dirname "${BASH_SOURCE[0]}")/_lib.sh"
cd "$ROOT" || exit 1
head2 "musey CLI"

MUSEY="$ROOT/bin/musey"
[ -x "$MUSEY" ] || { bad "bin/musey is not executable"; finish "musey"; }

# Checks one role catalog: valid JSON, non-empty array, every row has name/description/
# command, and every command starts a runtime that exists on this machine.
check_catalog() {
  local label="$1" json="$2" reason
  reason=$(printf '%s' "$json" | python3 -c 'import json,os,shutil,sys
try:
    d=json.load(sys.stdin)
except Exception as e:
    print("invalid json: %s" % e); sys.exit(1)
if not isinstance(d,list) or not d:
    print("not a non-empty array"); sys.exit(1)
bad=[]
skip_runtime = os.environ.get("ACCEPTANCE_CI") == "1"
for r in d:
    name=r.get("name") or "?"
    for k in ("name","description","command"):
        if not r.get(k):
            bad.append("%s missing %s" % (name,k))
    exe=(r.get("command") or "").split()[:1]
    exe=exe[0] if exe else ""
    if exe and not skip_runtime and not ((os.path.isabs(exe) and os.access(exe, os.X_OK)) or shutil.which(exe)):
        bad.append("%s command runtime not found: %s" % (name,exe))
if bad:
    print("; ".join(bad)); sys.exit(1)
print("%d roles, fields%s ok" % (len(d), " and runtimes" if not skip_runtime else " (CI: runtime presence skipped, pi not installed there)"))')
  if [ $? -eq 0 ]; then
    ok "$label: $reason"
  else
    bad "$label: $reason"
  fi
}

# Every role template must run on pi with the trae-cn provider, and must never name
# the exhausted or non-trae providers (minimax-code exhausts quota and crashes pi in
# the undici decompress interceptor; codearts/auto/group are not the chosen provider).
# Runs on any machine: probe templates are checked the same way as the real folder.
check_runtime() {
  local label="$1" dir="$2" reason
  reason=$(TPL_DIR="$dir" python3 -c 'import glob,os,re,sys
d=os.environ["TPL_DIR"]
files=sorted(glob.glob(os.path.join(d,"*.md")))
if not files:
    print("no template to check"); sys.exit(1)
bad=[]
for f in files:
    name=os.path.basename(f)
    m=re.search(r"^command:(.*)$", open(f,encoding="utf-8").read(), re.M)
    if not m:
        bad.append("%s: no command field" % name); continue
    cmd=m.group(1).strip()
    exe=cmd.split()[0] if cmd.split() else ""
    if os.path.basename(exe) != "pi":
        bad.append("%s: runtime is %r, want pi" % (name,exe))
    if "trae-cn/" not in cmd:
        bad.append("%s: command names no trae-cn/ provider" % name)
    for banned in ("minimax-code","minimax-cn","codearts","auto/","group/"):
        if banned in cmd:
            bad.append("%s: command names banned provider %s" % (name,banned))
if bad:
    print("; ".join(bad)); sys.exit(1)
print("%d templates all on pi + trae-cn" % len(files))')
  if [ $? -eq 0 ]; then
    ok "$label: $reason"
    return 0
  fi
  bad "$label: $reason"
  return 1
}

# A role body must never tell the child to report to $HC_TERMINAL_ID: inside the child
# that variable is the child itself, so the report goes nowhere. The parent address
# comes from the assignment instead. Probe both directions so the check cannot rot.
check_report_addr() {
  local dir="$1" reason
  reason=$(TPL_DIR="$dir" python3 -c 'import glob,os,re,sys
d=os.environ["TPL_DIR"]
files=sorted(glob.glob(os.path.join(d,"*.md")))
if not files:
    print("no template to check"); sys.exit(1)
bad=[]
for f in files:
    name=os.path.basename(f)
    for i,line in enumerate(open(f,encoding="utf-8"),1):
        s=line.replace("$","")
        hit=re.search(r"hc\s+send\s+HC_TERMINAL_ID", s)
        ok=re.search(r"hc\s+send\s+<", s)
        if hit and not ok:
            bad.append("%s:%d reports to HC_TERMINAL_ID" % (name,i))
if bad:
    print("; ".join(bad)); sys.exit(1)
print("%d templates report to the parent address, none to HC_TERMINAL_ID" % len(files))')
  if [ $? -eq 0 ]; then
    ok "$1: $reason"
    return 0
  fi
  bad "$1: $reason"
  return 1
}

FIX=$(mktemp -d)
trap 'rm -rf "$FIX"' EXIT
cat > "$FIX/probe-role.md" <<'MD'
---
name: probe-role
description: probe role for the JSON contract check
command: /bin/sh
---

probe
MD

OUT=$(MUSEY_TPL_DIR="$FIX" "$MUSEY" --json roles 2>/dev/null)
if [ -z "$OUT" ]; then
  bad "musey roles --json produced no output"
else
  check_catalog "role catalog JSON (probe template)" "$OUT"
fi

# The runtime rule also runs on a machine with no role template installed: one probe
# template that obeys the rule must pass, one that breaks it must fail (so the check
# cannot rot into a no-op).
mkdir -p "$FIX/rt-ok" "$FIX/rt-bad"
printf -- '---\nname: ok\ncommand: pi --model trae-cn/deepseek-v4.1-flash-max\n---\n\nprobe\n' > "$FIX/rt-ok/ok.md"
printf -- '---\nname: bad\ncommand: codex --no-daemon\n---\n\nprobe\n' > "$FIX/rt-bad/bad.md"
if ( check_runtime "runtime rule (probe template)" "$FIX/rt-ok" ) >/dev/null 2>&1; then
  ok "runtime rule (probe template): pi + trae-cn accepted"
else
  bad "runtime rule (probe template) rejected a valid pi + trae-cn command"
fi
if ( check_runtime "runtime rule (probe template)" "$FIX/rt-bad" ) >/dev/null 2>&1; then
  bad "runtime rule (probe template) accepted a codex command (check is a no-op)"
else
  ok "runtime rule (probe template): codex command rejected"
fi

mkdir -p "$FIX/addr-ok" "$FIX/addr-bad"
printf -- '---\nname: ok\ncommand: pi --model trae-cn/deepseek-v4.1-flash-max\n---\n\nReport with hc send <parent>.\n' > "$FIX/addr-ok/ok.md"
printf -- '---\nname: bad\ncommand: pi --model trae-cn/deepseek-v4.1-flash-max\n---\n\nReport with hc send $HC_TERMINAL_ID.\n' > "$FIX/addr-bad/bad.md"
if ( check_report_addr "$FIX/addr-ok" ) >/dev/null 2>&1; then
  ok "report address (probe template): parent address accepted"
else
  bad "report address (probe template) rejected a template that names the parent"
fi
if ( check_report_addr "$FIX/addr-bad" ) >/dev/null 2>&1; then
  bad "report address (probe template) accepted hc send HC_TERMINAL_ID (check is a no-op)"
else
  ok "report address (probe template): HC_TERMINAL_ID rejected"
fi

TPLDIR="${MUSEY_TPL_DIR:-$HOME/.config/herdr-core/templates}"
if ls "$TPLDIR"/*.md >/dev/null 2>&1; then
  OUT=$("$MUSEY" --json roles 2>/dev/null)
  if [ -z "$OUT" ]; then
    bad "musey roles --json produced no output for $TPLDIR"
  else
    check_catalog "real role catalog ($TPLDIR)" "$OUT"
  fi
  check_runtime "real role runtimes ($TPLDIR)" "$TPLDIR"
  check_report_addr "$TPLDIR"

  A=$("$MUSEY" roles 2>/dev/null)
  B=$("$MUSEY" templates 2>/dev/null)
  if [ -n "$A" ] && [ "$A" = "$B" ]; then
    ok "musey templates and musey roles print the same thing (one data source)"
  else
    bad "musey templates and musey roles differ"
  fi
else
  ok "no role template on this machine (CI or not installed), skipping the real folder check"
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
