#!/usr/bin/env bash
# 批量派工器：并行起 codex exec，输出各自日志，跑完自动汇总。
# 用法： tools/dispatch/dispatch.sh <manifest> [每批并发数] [日志目录名]
# manifest 每行：<名字>|<任务文件路径>[|<工作目录>]
#
# 注意：macOS 自带 bash 3.2 在 zh_CN.UTF-8 下会吞掉脚本里中文字符的一个字节，
# 导致 codex 报 invalid UTF-8。所以这里所有 shell 字面量只用 ASCII，
# 中文指令一律走 stdin 管道交给 codex 自己读文件。
set -o pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
MANIFEST="${1:?用法: dispatch.sh <manifest> [并发数]}"
PAR="${2:-4}"
OUT="$ROOT/.dispatch/${3:-run}"
mkdir -p "$OUT"
: > "$OUT/summary.txt"

run_one() {
  name="$1"; task="$2"; dir="$3"
  log="$OUT/$name.log"
  start=$(date +%s)
  if [ ! -d "$dir" ]; then
    printf '%-12s BAD  目录不存在 %s\n' "$name" "$dir" >> "$OUT/summary.txt"; return 0
  fi
  ( cd "$dir" && { cat "$task"; printf '\n\n[extra] Do not run git add or git commit. When finished, the last line of your reply must be exactly: RESULT: DONE, or RESULT: BLOCKED followed by one short line explaining why.\n'; } \
      | codex exec --dangerously-bypass-hook-trust - > "$log" 2>&1 )
  rc=$?
  end=$(date +%s)
  result=$(grep -o 'RESULT: [A-Z]*' "$log" 2>/dev/null | tail -1)
  [ -z "$result" ] && result="RESULT: NOPLAN"
  printf '%-12s %-16s %4ds rc=%s %s\n' "$name" "$(basename "$task")" "$((end-start))" "$rc" "$result" >> "$OUT/summary.txt"
}

n=0
while IFS= read -r line || [ -n "$line" ]; do
  case "$line" in ''|\#*) continue;; esac
  name=$(printf '%s' "$line" | cut -d'|' -f1)
  task=$(printf '%s' "$line" | cut -d'|' -f2)
  dir=$(printf '%s' "$line" | cut -d'|' -f3)
  [ -z "$dir" ] && dir="$ROOT"
  run_one "$name" "$task" "$dir" &
  n=$((n+1))
  if [ $((n % PAR)) -eq 0 ]; then wait; fi
done < "$MANIFEST"
wait
echo "----- 汇总 -----"
cat "$OUT/summary.txt"
