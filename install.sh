#!/usr/bin/env bash
# 一键恢复 Musey 的 Herdr 工作台主题：布局 / mods / 角色模板 / 界面汉化 / 个人约定
set -euo pipefail
# bash 3.2 在 UTF-8 locale 下会把紧跟变量展开的中文字符并进变量名，强制单字节解析
# （python3 / node 在 C locale 下自动走 UTF-8 模式，中文输出不受影响）
export LC_ALL=C LANG=C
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
# 共享代码（shared/*.js）复制进各 mod：Herdr 禁止跨 mod import，只能靠复制分发
bash "$HERE/tools/sync-shared.sh"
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
# 清掉上一次装过、这次仓库里已经删掉的提示词（只认自己装过的清单，用户手写的不动）
PROMPT_MANIFEST="$HOME/.config/herdr-core/prompts/.musey-installed"
if [ -f "$PROMPT_MANIFEST" ]; then
  while read -r old; do
    [ -n "$old" ] || continue
    [ -e "$HERE/prompts/$old" ] && continue
    rm -f "$HOME/.config/herdr-core/prompts/$old"
    echo "  已清理旧提示词: $old"
  done < "$PROMPT_MANIFEST"
fi
: > "$PROMPT_MANIFEST"
for f in "$HERE"/prompts/*.md; do
  [ -e "$f" ] || continue
  basename "$f" >> "$PROMPT_MANIFEST"
done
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
# 顶栏一排按钮一次改完：去掉「变更」、加项目/目标/待办/模板、图标换同一套彩色卡片。
# 内置 sheet-tabs 升级后会被重解压，这里必须重跑；幂等，连跑两次第二次零改动。
python3 "$HERE/tools/patch_sheet_tabs.py"
# 官方「新建/打开 worktree…」入口下线：它写 ~/.herdr/worktrees/，和自研左栏不互通
python3 "$HERE/tools/patch_worktree_menu.py"
# W4：worktree 面板挂进左栏（与空间/智能体并列）。待办按钮留在右上角顶栏，不放左栏
python3 "$HERE/tools/patch_layout_worktrees.py"
# 清掉已删 mod 留在 shared.json 里的死键（幂等）
python3 "$HERE/tools/clean_shared_keys.py"

echo "== 6/6 个人约定 =="
mkdir -p "$APP"
cp "$HERE/docs/本机约定.md" "$APP/AGENTS.local.md"
echo "  已装 AGENTS.local.md"

mkdir -p "$HOME/.local/bin"
ln -sf "$HERE/bin/musey" "$HOME/.local/bin/musey"
echo "  已装命令: musey（$HOME/.local/bin/musey）"

echo "完成。mod 热重载，一般不用重启 app。"
