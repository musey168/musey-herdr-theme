#!/usr/bin/env bash
# 一键恢复本机的工作台配置：布局 / 角色模板 / 界面汉化
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"

echo "== 1/4 布局（main / cockpit） =="
mkdir -p ~/.config/herdr-app/layouts
for f in "$HERE"/layouts/*.json; do
  [ -e "$f" ] || continue
  cp "$f" ~/.config/herdr-app/layouts/
  echo "  已装 $(basename "$f")"
done

echo "== 2/4 角色模板 =="
if [ -f ~/.local/share/matt-templates/sync.py ]; then
  python3 ~/.local/share/matt-templates/sync.py
else
  mkdir -p ~/.config/herdr-core/templates
  cp "$HERE"/templates/*.md ~/.config/herdr-core/templates/
  echo "  已装 $(ls "$HERE"/templates/*.md | wc -l | tr -d ' ') 个模板"
fi

echo "== 3/4 界面汉化 =="
python3 "$HERE/tools/apply.py" herdr
python3 "$HERE/tools/apply.py" cockpit1
python3 "$HERE/tools/apply.py" cockpit2
python3 "$HERE/tools/apply.py" cockpit3
python3 "$HERE/tools/templates_zh.py"

echo "== 4/4 个人约定 =="
mkdir -p ~/.config/herdr-app
[ -f "$HERE/AGENTS.local.md" ] && cp "$HERE/AGENTS.local.md" ~/.config/herdr-app/AGENTS.local.md && echo "  已装 AGENTS.local.md"

echo "完成。Herdr 的 mod 会热重载，一般不用重启 app。"
