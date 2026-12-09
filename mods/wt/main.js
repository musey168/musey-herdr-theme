// 顶栏的 worktree 按钮：新建 / 打开当前仓库的 worktree。
// 角色：布局里的按钮（默认），以及点开后的弹出菜单（"menu"）。
import { View, div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { openOverlay, closeOverlay, props, props as blockProps, spaces, panes, theme } from "herdr";

const ICON = "mods/workspace-chrome/branch.svg";

// 当前空间和它的工作目录：worktree 从这里长出来。
function target() {
  const space = spaces().find((s) => s.active) ?? spaces()[0];
  const pane = panes().find((p) => p.focused);
  return { space: space?.id, folder: pane?.cwd ?? space?.folder };
}

export default class WorktreeButton extends View {
  init() {
    const overlay = props()?.overlay;
    this.role = overlay ? (props()?.role ?? "menu") : (blockProps()?.role ?? "toggle");
  }

  render(cx) {
    const t = theme();
    if (this.role === "menu") return this.menu(t, cx);
    const stop = (_e, cx) => cx.stop_propagation();
    return h_flex().size_full().pr(10).items_center().bg(t.chrome).border_b(1).border_color(t.border)
      .child(h_flex().id("wt-toggle").h(26).px(8).gap(5).flex_none().items_center().rounded(6)
        .text_size(12).text_color(t.muted).hover((s) => s.bg(t.hover)).on_mouse_down("left", stop)
        .on_click(() => openOverlay({ mod: "wt", kind: "popup", width: 220, height: 96, props: { role: "menu" } }))
        .child(svg(ICON).size(15).flex_none()).child("worktree"));
  }

  menu(t, cx) {
    const row = (id, label, action) => div().id(id).h(32).px(10).gap(8).flex_none().items_center().rounded(6)
      .text_size(12.5).text_color(t.foreground).hover((s) => s.bg(t.hover))
      .on_click(() => { action(); closeOverlay(props()?.overlay); })
      .child(svg(ICON).size(14).text_color(t.muted)).child(label);
    return v_flex().p(6).gap(2).bg(t.popover)
      .child(row("wt-new", "新建 worktree…", () => openOverlay({ mod: "worktree", kind: "dialog", width: 460, height: 280, props: { ...target(), action: "new" } })))
      .child(row("wt-open", "打开 worktree…", () => openOverlay({ mod: "worktree", kind: "dialog", width: 560, height: 480, props: { ...target(), action: "open" } })));
  }
}
