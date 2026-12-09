#!/usr/bin/env bash
# 一键恢复 Musey 的 Herdr 工作台主题：布局 / mods / 角色模板 / 界面汉化 / 个人约定
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
APP="$HOME/.config/herdr-app"
THEME="musey-herdr-theme"

echo "== 1/5 主题布局（$THEME）=="
mkdir -p "$APP/layouts"
cp "$HERE/layouts/$THEME.json" "$APP/layouts/$THEME.json"
if command -v herdr-app >/dev/null 2>&1; then
  # 直接改文件会被 app 内存里的旧布局盖回去，必须走 layout.set
  JSON="$(python3 -c "import json,sys;print(json.dumps(json.load(open(sys.argv[1])),ensure_ascii=False))" "$APP/layouts/$THEME.json")"
  herdr-app do layout.set --layout "$JSON" >/dev/null
  herdr-app do layout.switch --name "$THEME" >/dev/null
fi
echo "  已装 $THEME"

echo "== 2/5 自研 mods =="
for d in "$HERE"/mods/*/; do
  [ -d "$d" ] || continue
  name="$(basename "$d")"
  mkdir -p "$APP/mods/$name"
  cp -R "$d". "$APP/mods/$name/"
  echo "  已装 mod: $name"
done

echo "== 3/5 角色模板 =="
if [ -f "$HOME/.local/share/matt-templates/sync.py" ]; then
  python3 "$HOME/.local/share/matt-templates/sync.py"
else
  mkdir -p "$HOME/.config/herdr-core/templates"
  cp "$HERE"/templates/*.md "$HOME/.config/herdr-core/templates/"
  echo "  已装 $(ls "$HERE"/templates/*.md | wc -l | tr -d ' ') 个模板"
fi

echo "== 4/5 界面汉化 =="
python3 "$HERE/tools/apply.py" herdr
python3 "$HERE/tools/apply.py" cockpit1
python3 "$HERE/tools/apply.py" cockpit2
python3 "$HERE/tools/apply.py" cockpit3
python3 "$HERE/tools/templates_zh.py"
# 内置 sheet-tabs 升级后会被重解压，模板按钮要重新插进去
python3 "$HERE/tools/patch_tabs.py"

echo "== 5/5 个人约定 =="
mkdir -p "$APP"
cp "$HERE/AGENTS.local.md" "$APP/AGENTS.local.md"
echo "  已装 AGENTS.local.md"

echo "完成。mod 热重载，一般不用重启 app。"
