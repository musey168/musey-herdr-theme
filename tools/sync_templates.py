#!/usr/bin/env python3
"""Regenerate herdr-core templates from the mattpocock-skills plugin cache.

Source of truth: the plugin's SKILL.md files (frontmatter -> name/description,
body -> the role's instructions). Output: ~/.config/herdr-core/templates/<name>.md
Run again after the mattpocock plugin updates.
"""
import json, os, re, pathlib

CACHE = pathlib.Path.home() / ".codex/plugins/cache/mattpocock/mattpocock-skills"
OUT = pathlib.Path.home() / ".config/herdr-core/templates"
OVERLAY = pathlib.Path(__file__).resolve().parent.parent / "i18n" / "templates_zh.json"
ZH = json.load(open(OVERLAY, encoding="utf-8")) if OVERLAY.exists() else {}

# Not roles: a router, in-session rhetoric, duplicates, or Claude-Code-only.
SKIP = {"ask-matt", "wait-what", "grill-me", "loop-me", "claude-handoff",
        "git-guardrails-claude-code"}

HEAD = """You are a `{name}`, started by a lead agent through herdr-core (`hc`).

## How to work

"""

TAIL = """
## Reporting

- Your lead is the `parent` field of `hc get $HC_TERMINAL_ID --json`, unless the task names another terminal.
- Send `hc send <lead> "<the outcome in 1-3 lines, report path>"` when you're done or stuck.

## Your task
"""


def one_line(text: str) -> str:
    return re.sub(r"[\r\n]+", " ", text).replace('"', "'").strip()


def parse(text: str):
    m = re.search(r"^---\n(.*?)\n---\n?", text, re.S)
    if not m:
        return None, text
    fm, body = m.group(1), text[m.end():]
    name = re.search(r"^name:\s*(.+)$", fm, re.M)
    desc = re.search(r"^description:\s*(.+)$", fm, re.M)
    if not name:
        return None, text
    return (name.group(1).strip().strip('"'),
            one_line(desc.group(1).strip().strip('"')) if desc else ""), body


def main() -> None:
    version = sorted(CACHE.iterdir())[-1]
    OUT.mkdir(parents=True, exist_ok=True)
    made = []
    for skill in sorted((version / "skills").rglob("SKILL.md")):
        parsed, body = parse(skill.read_text())
        if not parsed:
            continue
        name, desc = parsed
        if name in SKIP:
            continue
        desc = ZH.get(name, desc)
        (OUT / f"{name}.md").write_text(
            f"---\nname: {name}\ndescription: {desc}\ncommand: codex --no-daemon\n---\n"
            + HEAD.format(name=name) + body.strip() + "\n" + TAIL)
        made.append(name)
    print(f"{len(made)} templates in {OUT}")
    print(" ".join(made))


if __name__ == "__main__":
    main()
