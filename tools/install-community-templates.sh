#!/usr/bin/env bash
# 装社区角色模板到本机模板目录，供 Musey 逐个试用。
# 为什么要它：仓库自研模板层是空的（转换来的那批已删），先把社区里公认好用的角色装上，
# 试用之后由我们自研重写真正好用的那些进仓库。
#
# 机制：每个模板取上游原文，只改两处 ——
#   1) frontmatter 的 command 换成本机有的 agent（本机只有 codex / pi）；
#   2) 追加 source / license 两个字段，方便日后溯源与清理。
# 带 source 字段的文件不会被 install.sh 的清理逻辑删掉。
set -euo pipefail

TPL_DIR="$HOME/.config/herdr-core/templates"
mkdir -p "$TPL_DIR"

# name|raw url|source|license
LIST=$(cat <<'EOF'
aw-planner|https://raw.githubusercontent.com/robertodf99/fde-toolkit/main/packages/agent-workflow/hc/templates/aw-planner.md|robertodf99/fde-toolkit|MIT
aw-implementer|https://raw.githubusercontent.com/robertodf99/fde-toolkit/main/packages/agent-workflow/hc/templates/aw-implementer.md|robertodf99/fde-toolkit|MIT
aw-reviewer|https://raw.githubusercontent.com/robertodf99/fde-toolkit/main/packages/agent-workflow/hc/templates/aw-reviewer.md|robertodf99/fde-toolkit|MIT
coordinator|https://raw.githubusercontent.com/jeff-arn/herdr-templates/main/templates/coordinator.md|jeff-arn/herdr-templates|unspecified
deep-research|https://raw.githubusercontent.com/jeff-arn/herdr-templates/main/templates/deep-research.md|jeff-arn/herdr-templates|unspecified
design-impl|https://raw.githubusercontent.com/jeff-arn/herdr-templates/main/templates/design-impl.md|jeff-arn/herdr-templates|unspecified
evidence-slice|https://raw.githubusercontent.com/jeff-arn/herdr-templates/main/templates/evidence-slice.md|jeff-arn/herdr-templates|unspecified
eval-bench|https://raw.githubusercontent.com/jeff-arn/herdr-templates/main/templates/eval-bench.md|jeff-arn/herdr-templates|unspecified
EOF
)

# 社区模板的原文描述是英文；面板列表直接显示 description，所以这里给每个模板配一句中文描述，
# 原文挪到 description_en 保留。试用阶段正文一律不改，保持上游原样便于如实评估。
zh_desc() {
  case "$1" in
    aw-planner)      echo "看一张票据或一段任务，产出一份可验证的计划，不改代码。" ;;
    aw-implementer) echo "按已确认的计划实现功能与修 bug，逐条给出验收证据。" ;;
    aw-reviewer)     echo "对着验收标准和仓库规范，独立审最终 diff。" ;;
    coordinator)     echo "把一个目标切给多个子会话，父会话只做验收与汇总。" ;;
    deep-research)   echo "一个研究问题走「画图 → 查证 → 判断 → 综合」四步。" ;;
    design-impl)     echo "按已批准的设计文档，实现其中一个切片。" ;;
    evidence-slice)  echo "对着一个行为回源码核验，只读不改。" ;;
    eval-bench)      echo "逐条评估一个枚举集合，产出通过/失败矩阵。" ;;
    *)               echo "" ;;
  esac
}

fetch() {
  if command -v curl >/dev/null 2>&1; then curl -fsSL "$1"
  else wget -qO- "$1"
  fi
}

while IFS='|' read -r name url source license; do
  [ -n "${name}" ] || continue
  out="$TPL_DIR/${name}.md"
  if ! fetch "${url}" > "${out}.tmp"; then
    echo "  拉取失败，跳过：${name} (${url})"
    rm -f "${out}.tmp"
    continue
  fi
  python3 - "${out}.tmp" "${out}" "${source}" "${license}" "$(zh_desc "${name}")" <<'PY'
import re, sys
src, dst, source, license_ = sys.argv[1:5]
text = open(src, encoding="utf-8").read()
def set_field(key, value):
    global text
    pat = re.compile(rf"^{key}:.*$", re.M)
    if pat.search(text):
        text = pat.sub(f"{key}: {value}", text, count=1)
    else:
        text = re.sub(r"^(command:.*)$", rf"\1\nsource: {source}\nlicense: {license_}", text, count=1, flags=re.M)
set_field("command", "codex --no-daemon")
set_field("source", source)
set_field("license", license_)
zh = sys.argv[5] if len(sys.argv) > 5 else ""
if zh:
    import re as _re
    m = _re.search(r"^description:.*$", text, _re.M)
    if m:
        text = text[:m.start()] + "description_en: " + m.group(0)[len("description:"):].strip() + "\ndescription: " + zh + text[m.end():]
    else:
        text = _re.sub(r"^(name:.*)$", rf"\1\ndescription: {zh}", text, count=1, flags=_re.M)
open(dst, "w", encoding="utf-8").write(text)
PY
  rm -f "${out}.tmp"
  echo "  已装社区模板：${name}（来源 ${source}）"
done <<< "$LIST"

echo "模板目录：$TPL_DIR"
hc templates 2>/dev/null | python3 -c "
import json,sys
try: d=json.load(sys.stdin)
except Exception: sys.exit(0)
print('当前共', len(d.get('templates',[])), '个模板')
" || true
