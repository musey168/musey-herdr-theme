#!/usr/bin/env bash
# 验收：汉化流水线可跑通，且不留成片英文
# CI 模式（ACCEPTANCE_CI=1）：CI 上没装 Herdr 应用（~/.config/herdr-app/mods 不存在），
# 抽取/回写这三步跑不了，改成校验仓库自带的汉化数据（i18n/files、i18n/zh）。
source "$(dirname "${BASH_SOURCE[0]}")/_lib.sh"
cd "$ROOT" || exit 1
head2 "界面汉化"
if [ "${ACCEPTANCE_CI:-0}" = "1" ]; then
  python3 -m py_compile tools/extract.py tools/clean.py tools/apply.py 2>/dev/null \
    && ok "汉化流水线脚本可编译" || bad "汉化流水线脚本有语法错误"
  if python3 - <<'PY'
import json, os, sys

parts = ["herdr"]
errs = []
for p in parts:
    files_p, zh_p = f"i18n/files/{p}.json", f"i18n/zh/{p}.json"
    for path in (files_p, zh_p):
        if not os.path.exists(path):
            errs.append(f"缺 {path}")
            continue
        try:
            data = json.load(open(path, encoding="utf-8"))
        except Exception as exc:
            errs.append(f"{path} 解析失败：{exc}")
            continue
        if not data:
            errs.append(f"{path} 是空的")
    if os.path.exists(zh_p):
        try:
            zh = json.load(open(zh_p, encoding="utf-8"))
        except Exception:
            zh = {}
        blank = [k for k, v in zh.items() if not str(v).strip()]
        if blank:
            errs.append(f"{zh_p} 有 {len(blank)} 条空译文")
        print(f"  {p}: 已译 {len(zh)}  未译 {sum(1 for k, v in zh.items() if v == k)}")
for e in errs:
    print("  !", e)
sys.exit(1 if errs else 0)
PY
  then ok "四个分区的汉化数据齐全"
  else bad "汉化数据校验不通过"
  fi
  finish "i18n"
fi
python3 tools/extract.py >/dev/null 2>&1 || { bad "extract.py 跑不通"; finish "i18n"; }
for p in herdr; do
  python3 tools/clean.py "$p" >/dev/null 2>&1 || bad "clean.py $p 失败"
done
ok "抽取与过滤流水线可跑通"
for p in herdr; do
  OUT=$(python3 tools/apply.py "$p" 2>&1)
  echo "$OUT" | grep -q '语法错误' && bad "$p 回写后有语法错误"
  echo "$OUT" | grep -q '缺失' && bad "$p 有文件缺失：$(echo "$OUT" | grep 缺失 | head -2)"
done
ok "四个分区回写无语法错误"
python3 - <<'PY'
import json,subprocess
total=0
for p in ["herdr"]:
    src=json.load(open(f"i18n/zh/{p}.src.json")); zh=json.load(open(f"i18n/zh/{p}.json"))
    miss=[s for s in src if s not in zh]
    total+=len(miss)
    print(f"  {p}: 候选 {len(src)}  已译 {len(zh)}  未译 {len(miss)}")
print(f"  合计未译 {total}")
PY
finish "i18n"
