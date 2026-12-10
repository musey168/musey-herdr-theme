#!/usr/bin/env bash
# 一键恢复 Musey 的 Herdr 工作台主题：布局 / mods / 提示词模板 / 界面汉化 / 个人约定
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
for d in "$HERE"/mods/*/; do
  [ -d "$d" ] || continue
  name="$(basename "$d")"
  mkdir -p "$APP/mods/$name"
  cp -R "$d". "$APP/mods/$name/"
  echo "  已装 mod: $name"
done
# 清掉已下线的自研 mod：LoopForge 的 mods/projects、LoopX 的 mods/goals、
# 工作区面板 mods/worktrees 均于 2026-12-10 按用户指令删除
for stale in projects goals worktrees; do
  if [ -d "$APP/mods/$stale" ]; then
    rm -rf "$APP/mods/$stale"
    echo "  已清理已下线的 mod: $stale"
  fi
done
for stale in projects musey-goals worktrees; do
  if [ -d "$APP/data/$stale" ]; then
    rm -rf "$APP/data/$stale"
    echo "  已清理已下线的数据: data/$stale"
  fi
done

echo "== 3/6 提示词模板 =="
# 角色模板已于 2026-12-10 按用户指令全部下线，这里把机器上残留的清掉
if [ -d "$HOME/.config/herdr-core/templates" ]; then
  rm -f "$HOME"/.config/herdr-core/templates/*.md
  rmdir "$HOME/.config/herdr-core/templates" 2>/dev/null || true
  echo "  已清理角色模板目录"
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
echo "== 4/6 常驻技能 =="
# 默认不装。2026-12-10 用户明确：只换主题，没让装技能 —— 装技能属于改本机的
# ~/.codex/skills，不是换主题的一部分，会顶掉用户自己那套。要装显式加 --with-skills。
if [ "${1:-}" = "--with-skills" ]; then
  mkdir -p "$HOME/.codex/skills"
  for d in "$HERE"/skills/*/; do
    [ -d "$d" ] || continue
    name="$(basename "$d")"
    mkdir -p "$HOME/.codex/skills/$name"
    cp -R "$d". "$HOME/.codex/skills/$name/"
    echo "  已装 skill: $name"
  done
else
  echo "  跳过（要装加 --with-skills）"
fi

echo "== 5/6 界面汉化 =="
python3 "$HERE/tools/apply.py" herdr
# 顶栏一排按钮一次改完：去掉「变更」、加项目/目标/待办/模板、图标换同一套彩色卡片。
# 内置 sheet-tabs 升级后会被重解压，这里必须重跑；幂等，连跑两次第二次零改动。
python3 "$HERE/tools/patch_sheet_tabs.py"
# 官方「新建/打开 worktree…」入口下线：自研工作区面板已于 2026-12-10 按用户指令删除，
# 官方那套写 ~/.herdr/worktrees/，与本仓库的 musey new 路径不互通，两个入口都收掉
python3 "$HERE/tools/patch_worktree_menu.py"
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
