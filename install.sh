#!/usr/bin/env bash
# 一键恢复 Musey 的 Herdr 工作台主题：布局 / mods / 角色模板 / 界面汉化 / 个人约定
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
APP="$HOME/.config/herdr-app"
THEME="musey-herdr-theme"

# 注意：变量紧跟中文字符时 bash 3.2 会把中文并进变量名，必须用 ${VAR}
echo "== 1/6 主题布局（${THEME}）=="
mkdir -p "$APP/layouts"
cp "$HERE/layouts/$THEME.json" "$APP/layouts/$THEME.json"
if command -v herdr-app >/dev/null 2>&1; then
  # 直接改文件会被 app 内存里的旧布局盖回去，必须走 layout.set
  JSON="$(python3 -c "import json,sys;print(json.dumps(json.load(open(sys.argv[1])),ensure_ascii=False))" "$APP/layouts/$THEME.json")"
  herdr-app do layout.set --layout "$JSON" >/dev/null
  herdr-app do layout.switch --name "$THEME" >/dev/null
fi
echo "  已装 $THEME"

echo "== 2/6 自研 mods =="
for d in "$HERE"/mods/*/; do
  [ -d "$d" ] || continue
  name="$(basename "$d")"
  mkdir -p "$APP/mods/$name"
  cp -R "$d". "$APP/mods/$name/"
  echo "  已装 mod: $name"
done

echo "== 3/6 角色模板 =="
mkdir -p "$HOME/.config/herdr-core/templates"
if compgen -G "$HERE/templates/*.md" >/dev/null 2>&1; then
  cp "$HERE"/templates/*.md "$HOME/.config/herdr-core/templates/"
  echo "  已装 $(ls "$HERE"/templates/*.md | wc -l | tr -d ' ') 个自研模板"
else
  echo "  自研模板目录为空（当前用社区模板试用，见 tools/install-community-templates.sh）"
fi

# 提示词模板：点一下插进对话框那一类
mkdir -p "$HOME/.config/herdr-core/prompts"
if compgen -G "$HERE/prompts/*.md" >/dev/null 2>&1; then
  cp "$HERE"/prompts/*.md "$HOME/.config/herdr-core/prompts/"
  echo "  已装 $(ls "$HERE"/prompts/*.md | wc -l | tr -d ' ') 个提示词模板"
fi
# 清理我们自己的旧模板残留；带 source 字段的是社区模板，不动
for f in "$HOME"/.config/herdr-core/templates/*.md; do
  [ -e "$f" ] || continue
  b="$(basename "$f")"
  if grep -q '^source: ' "$f"; then continue; fi
  if [ ! -e "$HERE/templates/$b" ]; then rm -f "$f"; echo "  已清理旧模板: $b"; fi
done

echo "== 4/6 常驻技能 =="
mkdir -p "$HOME/.codex/skills"
for d in "$HERE"/skills/*/; do
  [ -d "$d" ] || continue
  name="$(basename "$d")"
  mkdir -p "$HOME/.codex/skills/$name"
  cp -R "$d". "$HOME/.codex/skills/$name/"
  echo "  已装 skill: $name"
done

echo "== 5/6 界面汉化 =="
python3 "$HERE/tools/apply.py" herdr
# 内置 sheet-tabs 升级后会被重解压，模板按钮要重新插进去
python3 "$HERE/tools/patch_tabs.py"

echo "== 6/6 个人约定 =="
mkdir -p "$APP"
cp "$HERE/docs/本机约定.md" "$APP/AGENTS.local.md"
echo "  已装 AGENTS.local.md"

mkdir -p "$HOME/.local/bin"
ln -sf "$HERE/bin/musey" "$HOME/.local/bin/musey"
echo "  已装命令: musey（$HOME/.local/bin/musey）"

echo "完成。mod 热重载，一般不用重启 app。"
