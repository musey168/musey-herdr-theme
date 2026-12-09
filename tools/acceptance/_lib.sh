#!/usr/bin/env bash
# 验收脚本公共库：统一 PASS/FAIL 输出，脚本退出码 0 = 全过。
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
PASS=0; FAIL=0
ok()   { PASS=$((PASS+1)); printf '  \033[32mPASS\033[0m %s\n' "$1"; }
bad()  { FAIL=$((FAIL+1)); printf '  \033[31mFAIL\033[0m %s\n' "$1"; }
head2() { printf '\n== %s ==\n' "$1"; }
finish() {
  printf '\n---- %s: %d 项通过 / %d 项失败 ----\n' "$1" "$PASS" "$FAIL"
  [ "$FAIL" -eq 0 ] || exit 1
  exit 0
}
# 仓库里不许出现的上游品牌名与外部来源痕迹
BRAND='mattpocock|matt pocock|ask-matt|claude-handoff|git-guardrails|herdr-reviewr|herdr-annotate|awesome-herdr|jetbrains/thinkrail'
