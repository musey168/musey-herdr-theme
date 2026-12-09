#!/usr/bin/env python3
"""Drop the keys nothing reads any more from ~/.config/herdr-app/shared.json.

Why: shared.json is the app's runtime scratch file, and it keeps every key a mod ever
wrote. The cockpit mod is gone, the 变更 review panel is gone, the agent trail and the
old worktree tree panel are gone — their keys just sit there. Removing them is the only
way to tell "a mod still wants this" from "a deleted mod left it".

Idempotent: a key that is already gone is not an error, and a file with nothing to drop is
not rewritten. The file is rewritten in place (temp file + rename) so a crash cannot leave
half a JSON behind.
"""
import json
import os
import sys
import tempfile

PATH = os.path.expanduser("~/.config/herdr-app/shared.json")
DEAD_PREFIXES = ("cockpit.", "agenttrail.")
DEAD_KEYS = ("wt-tree.screen", "wt-tree.panel", "review.subject")


def is_dead(key):
    return key in DEAD_KEYS or key.startswith(DEAD_PREFIXES)


def main() -> int:
    if not os.path.exists(PATH):
        print("  shared.json 不存在，跳过")
        return 0
    try:
        with open(PATH, encoding="utf-8") as f:
            data = json.load(f)
    except (ValueError, OSError) as e:
        print(f"  shared.json 读不出来，跳过：{e}", file=sys.stderr)
        return 0
    if not isinstance(data, dict):
        print("  shared.json 不是对象，跳过", file=sys.stderr)
        return 0
    dead = [k for k in data if is_dead(k)]
    if not dead:
        print("  shared.json 无死键")
        return 0
    for k in dead:
        del data[k]
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(PATH), prefix=".shared-", suffix=".json")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
            f.write("\n")
        os.replace(tmp, PATH)
    except OSError as e:
        if os.path.exists(tmp):
            os.unlink(tmp)
        print(f"  shared.json 写不回去：{e}", file=sys.stderr)
        return 1
    print(f"  shared.json 清掉 {len(dead)} 个死键：{', '.join(sorted(dead))}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
