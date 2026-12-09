#!/usr/bin/env python3
"""把 worktree 面板挂进左侧栏。

为什么：面板要跟官方的「空间 / 智能体」并列在左栏（E5/E13），而左栏由布局
定死。仓库的 layouts/ 由别的 worker 改，所以这个脚本改的是**已安装**的布局
（~/.config/herdr-app/layouts/musey-herdr-theme.json），改完用 layout.set 让
app 立刻生效。仓库里的布局文件一个字节都不动。

幂等：同名区块只会被更新一次，重复跑不会出现两个。

用法：python3 tools/patch_layout_worktrees.py [--dry]
"""
import copy
import json
import os
import subprocess
import sys

APP = os.path.expanduser("~/.config/herdr-app")
LAYOUT = os.path.join(APP, "layouts", "musey-herdr-theme.json")

# 左栏里要加的两块：工作区面板，和待办入口。
WORKTREES = {
    "id": "worktrees",
    "type": "block",
    "content": {"mod": "worktrees", "props": {"part": "sidebar"}},
    "size": {"weight": 1},
    "min": 120,
}


def find_node(node, node_id):
    """布局树里 id 为 node_id 的那个节点。"""
    if not isinstance(node, dict):
        return None
    if node.get("id") == node_id:
        return node
    for child in node.get("children", []) or []:
        found = find_node(child, node_id)
        if found:
            return found
    return None


def patch(layout):
    """把两块塞进左栏的列表列。返回 (新布局, 改了什么)。"""
    sidebar = find_node(layout, "sidebar")
    if sidebar is None:
        raise SystemExit("布局里没有 sidebar 节点，未改动")
    lists = find_node(sidebar, "sidebar-lists")
    if lists is None:
        raise SystemExit("布局里没有 sidebar-lists 节点，未改动")
    children = lists.get("children")
    if children is None:
        raise SystemExit("sidebar-lists 不是一个列，未改动")

    out = copy.deepcopy(layout)
    lists = find_node(out, "sidebar-lists")
    children = lists["children"]
    wanted = [WORKTREES]
    changed = []
    for block in wanted:
        for i, child in enumerate(children):
            if child.get("id") == block["id"]:
                if child != block:
                    children[i] = copy.deepcopy(block)
                    changed.append(f"{block['id']}：已更新")
                else:
                    changed.append(f"{block['id']}：已在")
                break
        else:
            children.append(copy.deepcopy(block))
            changed.append(f"{block['id']}：已加入")
    # 待办入口原来也在这列（2026-12-09 改成放右上角顶栏），这里顺手清掉。
    before = len(children)
    children[:] = [c for c in children if c.get("id") != "sidebar-todo"]
    if len(children) != before:
        changed.append("sidebar-todo：已移出左栏（待办改放右上角顶栏）")
    # 工作区面板排在智能体之后。
    order = {"spaces": 0, "agents": 1, "worktrees": 2}
    children.sort(key=lambda c: order.get(c.get("id"), 99))
    return out, changed


def apply(layout):
    """把布局交给 app。"""
    payload = json.dumps(layout, ensure_ascii=False)
    r = subprocess.run(["herdr-app", "do", "layout.set", "--layout", payload],
                       capture_output=True, text=True)
    if r.returncode != 0:
        print("  layout.set 失败：" + (r.stderr or r.stdout).strip())
        return False
    return True


def main():
    dry = "--dry" in sys.argv
    if not os.path.exists(LAYOUT):
        print(f"找不到 {LAYOUT}，跳过")
        return 0
    with open(LAYOUT, encoding="utf-8") as f:
        layout = json.load(f)

    # 自测：同一个函数跑两遍，第二遍不应该再改东西。
    once, first = patch(layout)
    twice, second = patch(once)
    if json.dumps(once, sort_keys=True) != json.dumps(twice, sort_keys=True):
        print("自测失败：跑第二遍布局变了")
        return 1
    print("自测：跑两遍结果一致")
    for line in first:
        print(f"  {line}")
    for line in second:
        print(f"  再跑：{line}")

    sidebar = find_node(once, "sidebar-lists")
    print("  左栏现在是：" + " → ".join(c.get("id", "?") for c in sidebar["children"]))

    if dry:
        print("  --dry：没有写文件")
        return 0
    with open(LAYOUT, "w", encoding="utf-8") as f:
        json.dump(once, f, ensure_ascii=False, indent=2)
        f.write("\n")
    if apply(once):
        print(f"  已改 {LAYOUT} 并让 app 生效")
    else:
        print(f"  已改 {LAYOUT}（app 未生效，重启或手动 layout.set）")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
