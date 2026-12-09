// The worktree panel: every checkout of the current repository, what an agent in each
// one is doing, and the three things a person wants to do with them — send a worker
// in, take one out, and put the finished ones on a shelf.
//
// It lives in the left sidebar, next to the spaces and the agents: there the list
// is one narrow column, so the rows are compact and the actions live in a small
// menu. As a dialog (the palette entry) it shows the same list wider.
//
// The panel is a pure panel: it reads git and the core, writes its own state
// (the shelf) in a file, and never touches the network.
import { View, div } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import {
  theme, spaces, panes, focused, run, home, notify, props, closeOverlay,
  openOverlay, checking, settings, shared, setShared,
} from "herdr";
import {
  DOT, branchOf, aheadBehind, splitShelf, defaultPath, wipName, terminalsIn,
  worstDot, needsYou, workerName, isAgent, propSignature, propDone, markPropDone,
} from "./model.js";
import {
  repoOf, listWorktrees, stateOf, addWorktree, removeWorktree, saveWip,
  pidsIn, killPids, templates, terminals, startWorker, readState, saveState,
} from "./store.js";

const MOD = "worktrees";
const POLL_MS = 5000;
const REFRESH_MS = 15000;

const stop = (_e, cx) => cx.stop_propagation();
const samePath = (a, b) => String(a ?? "").replace(/\/+$/, "") === String(b ?? "").replace(/\/+$/, "");

function S() {
  const b = Number(settings().ui_font_size) || 13;
  return { title: b + 1, body: b, small: b - 1, tiny: b - 2 };
}

export default class Worktrees extends View {
  init(_props, cx) {
    this.mode = "idle";        // "idle" | "new" | "dispatch" | "delete" | "menu"
    this.repo = null;          // { root, main, name }: the repository the panel shows
    this.items = [];           // the checkouts, with their state
    this.agents = [];          // the core's terminals, for the dots
    this.tpls = [];            // the role templates a worker can be started from
    this.error = null;
    this.busy = false;
    this.target = null;        // the checkout the mode is about
    this.tpl = null;           // the template chosen for a dispatch
    this.state = { archived: [], last: "", error: "", done: [] };
    this.rev = shared("worktrees.rev") ?? 0;
    this.newBranch = InputState.new({ placeholder: "分支名，如 feat/xxx" });
    this.newPath = InputState.new({ placeholder: "目录（留空用默认）" });
    this.task = InputState.new({ placeholder: "要这个 worker 做什么" });
    this.newBranch.on("submit", (_e, cx) => this.create(cx));
    this.task.on("submit", (_e, cx) => this.dispatch(cx));
    if (checking()) return;
    cx.spawn(async (cx) => {
      try {
        this.state = await readState();
        this.tpls = await templates();
        await this.refresh(cx);
        await this.actFromProps(cx);
      } catch (e) {
        this.error = String(e?.message ?? e);
        cx.notify();
      }
    });
    cx.timer.every(POLL_MS, (cx) => this.pollAgents(cx));
    cx.timer.every(REFRESH_MS, (cx) => this.refresh(cx));
  }

  // What this copy is for: the sidebar list, a dialog's form, or the menu.
  role() {
    const p = props() ?? {};
    if (p.part === "sidebar") return "sidebar";
    if (p.mode) return p.mode;
    return "list";
  }

  // Where a space sits now: its first terminal's folder, else the folder it was made in.
  placeOf(space) {
    const tabs = new Set((space.tabs ?? []).map((t) => t.id));
    return panes().find((p) => tabs.has(p.tab) && p.cwd)?.cwd ?? space.folder ?? null;
  }

  // The space that shows a checkout, if there is one.
  spaceFor(path) {
    return spaces().find((s) => samePath(this.placeOf(s), path));
  }

  // The folder the panel works from: the space in front of the person, else the
  // terminal they are in.
  currentFolder() {
    const p = props() ?? {};
    if (p.folder) return p.folder;
    const active = spaces().find((s) => s.active);
    const f = focused();
    return (active && this.placeOf(active)) || f?.cwd || home();
  }

  // The repositories the open spaces point at: the person picks the one to work in.
  repoChoices() {
    const out = new Map();
    for (const s of spaces()) {
      const folder = this.placeOf(s);
      if (!folder || out.has(folder)) continue;
      out.set(folder, { path: folder, name: folder.split("/").pop() });
    }
    return [...out.values()];
  }

  // The repository the panel looked at last: used when the space in front of the
  // person is not a repository at all.
  lastRepo() {
    return this.state.last ?? "";
  }

  // The repository of a folder, or null when the folder is not one (or is gone).
  async repoAt(folder) {
    if (!folder) return null;
    try {
      return await repoOf(folder);
    } catch {
      return null;
    }
  }

  // Switches to another repository: the space's folder, resolved to its main checkout.
  async pickRepo(folder, cx) {
    const repo = await this.repoAt(folder);
    if (!repo) {
      this.fail(`${folder} 不是 git 仓库`, cx);
      return cx.notify();
    }
    this.repo = repo;
    this.error = null;
    this.state.last = repo.root;
    await saveState(this.state);
    await this.refresh(cx);
  }

  // Everything the panel shows, read from git and the core.
  async refresh(cx) {
    // One refresh at a time: two at once would fight over the same state.
    if (this.refreshing) return this.refreshing;
    this.refreshing = (async () => {
      this.busy = true;
      cx.notify();
      try {
      // Another copy of the panel may have changed the shelf since this copy
      // started: the file is the truth about it.
      const file = await readState();
      this.state.archived = file.archived;
      this.state.done = file.done;
      if (file.last) this.state.last = file.last;
      const repo = this.repo ?? (await this.repoAt(this.currentFolder())) ?? (await this.repoAt(this.lastRepo()));
      if (!repo) {
        this.error = "当前目录不是 git 仓库";
        this.items = [];
        return cx.notify();
      }
      this.error = null;
      this.repo = repo;
      if (this.state.last !== repo.root) {
        this.state.last = repo.root;
        await saveState(this.state);
      }
      // A refresh that works clears the last complaint.
      if (this.state.error) {
        this.state.error = "";
        await saveState(this.state);
      }
      const list = await listWorktrees(repo.root);
      const agents = await terminals();
      this.agents = agents;
      const items = [];
      for (const wt of list) {
        const st = await stateOf(wt.path);
        const mine = terminalsIn(agents, wt.path).filter(isAgent);
        items.push({ ...wt, ...st, agents: mine, dot: worstDot(mine), needs: needsYou(mine) });
      }
      this.items = items;
      } catch (e) {
        this.error = String(e?.message ?? e);
      } finally {
        this.busy = false;
        cx.notify();
      }
    })().finally(() => { this.refreshing = null; });
    return this.refreshing;
  }

  // The dots change while the panel is open, so they are read on their own.
  async pollAgents(cx) {
    try {
      const agents = await terminals();
      this.agents = agents;
      for (const item of this.items) {
        const mine = terminalsIn(agents, item.path).filter(isAgent);
        item.agents = mine;
        item.dot = worstDot(mine);
        item.needs = needsYou(mine);
      }
      cx.notify();
    } catch {}
  }

  // Opens the checkout: its space if it has one, a new space if it does not.
  open(item) {
    const space = this.spaceFor(item.path);
    const overlay = props()?.overlay;
    if (overlay) closeOverlay(overlay);
    if (space) run("space.select", { id: space.id });
    else run("space.new", { folder: item.path, machine: "" });
  }

  // The space of a checkout, made when it has none. The app needs a moment to
  // show the new space, so we look again a few times.
  async ensureSpace(path) {
    const existing = this.spaceFor(path);
    if (existing) return existing.id;
    run("space.new", { folder: path, machine: "" });
    for (let i = 0; i < 10; i++) {
      await new Promise((r) => setTimeout(r, 150));
      const found = this.spaceFor(path);
      if (found) return found.id;
    }
    return null;
  }

  // A new checkout, and the space that shows it.
  async create(cx) {
    const branch = this.newBranch.value().trim();
    if (!branch) return;
    if (!this.repo) return;
    const path = this.newPath.value().trim() || defaultPath(home(), this.repo.name, branch);
    // Already there: nothing to make, just point at it.
    const existing = (await listWorktrees(this.repo.root)).find((w) => samePath(w.path, path));
    if (existing) {
      this.mode = "idle";
      await this.refresh(cx);
      notify({ title: "worktree 已经在了", body: path, level: "info" });
      return;
    }
    this.busy = true;
    cx.notify();
    const r = await addWorktree(this.repo.root, path, branch);
    this.busy = false;
    if (!r.ok) {
      this.fail(r.error || "新建 worktree 失败", cx);
      return cx.notify();
    }
    this.newBranch.set_value("");
    this.newPath.set_value("");
    this.mode = "idle";
    run("space.new", { folder: path, machine: "" });
    await this.refresh(cx);
    this.changed();
    this.closeSelf();
    notify({ title: "已建 worktree", body: `${branch} · ${path}`, level: "success" });
  }

  // Starts a worker in a checkout. It lands in that checkout's space, so it shows
  // up in Herdr and its state is visible.
  async send(item, template, task, cx) {
    if (!item || !template || !task) return;
    const names = this.agents.map((a) => a.name).filter(Boolean);
    const name = workerName(item.branch ?? item.path, names);
    this.busy = true;
    cx.notify();
    const spaceId = await this.ensureSpace(item.path);
    const r = await startWorker({ name, cwd: item.path, template, task, spaceId });
    this.busy = false;
    if (!r.ok) {
      this.fail(r.error, cx);
      return cx.notify();
    }
    this.task.set_value("");
    this.mode = "idle";
    this.target = null;
    await this.refresh(cx);
    this.changed();
    this.closeSelf();
    notify({ title: "已派工", body: `${name} · ${template} · ${item.branch ?? item.path}`, level: "success" });
  }

  // The dispatch form's button: what is in the form goes out.
  dispatch(cx) {
    const task = this.task.value().trim();
    this.send(this.target, this.tpl, task, cx);
  }

  // Takes a checkout out: the processes in it, then the space, then the checkout.
  async remove(item, keepWip, cx) {
    this.busy = true;
    cx.notify();
    if (keepWip && item.dirty > 0) {
      const wip = wipName(item.branch ?? item.path);
      const saved = await saveWip(item.path, wip);
      if (!saved.ok) {
        this.busy = false;
        this.fail(`存到 ${wip} 失败：${saved.error}`, cx);
        return cx.notify();
      }
      notify({ title: "改动已存到 wip 分支", body: wip, level: "info" });
    }
    const pids = await pidsIn(item.path);
    if (pids.length) await killPids(pids);
    const space = this.spaceFor(item.path);
    if (space) run("space.close", { id: space.id, confirmed: true });
    const r = await removeWorktree(this.repo.root, item.path);
    this.busy = false;
    this.mode = "idle";
    this.target = null;
    // A checkout that is gone has no place on the shelf.
    if (this.state.archived.includes(item.path)) {
      this.state.archived = this.state.archived.filter((p) => p !== item.path);
      await saveState(this.state, { replaceArchived: true });
    }
    if (!r.ok) this.fail(r.error || "删除 worktree 失败", cx);
    await this.refresh(cx);
    this.changed();
    this.closeSelf();
    if (r.ok) notify({ title: "已删除 worktree", body: item.path, level: "info" });
  }

  // Puts a checkout on the shelf, or takes it back.
  async archive(item, cx) {
    const shelf = new Set(this.state.archived);
    if (shelf.has(item.path)) shelf.delete(item.path);
    else shelf.add(item.path);
    this.state.archived = [...shelf];
    await saveState(this.state, { replaceArchived: true });
    this.changed();
    cx.notify();
  }

  // Something went wrong: the panel says so, and so does the next copy that opens.
  fail(message, cx) {
    this.error = message;
    this.state.error = message;
    cx.spawn(async () => { await saveState(this.state); });
    notify({ title: "工作区面板", body: message, level: "error" });
    cx.notify();
  }

  // The panel can be driven from the command line: a copy opened with props acts once.
  // herdr-app do tab.new --mod worktrees --props '{"action":"create","branch":"feat/x"}'
  async actFromProps(cx) {
    const p = props() ?? {};
    const action = p.action;
    if (action) {
      // The app reloads its mods when their files change, and a reloaded copy sees
      // the same props again. A command that already ran must not run twice.
      const signature = propSignature(p);
      if (propDone(this.state, signature)) return;
      markPropDone(this.state, signature);
      await saveState(this.state);
      const item = p.path ? this.items.find((i) => samePath(i.path, p.path)) : null;
      if (action === "create") {
        this.newBranch.set_value(p.branch ?? "");
        this.newPath.set_value(p.path ?? "");
        await this.create(cx);
        return;
      }
      if (!item) {
        this.fail(`面板里没有这个 worktree：${p.path ?? ""}`, cx);
        return cx.notify();
      }
      if (action === "open") this.open(item);
      else if (action === "archive") await this.archive(item, cx);
      else if (action === "delete") await this.remove(item, p.keepWip ?? true, cx);
      else if (action === "dispatch") await this.send(item, p.template ?? this.tpls[0]?.name, p.task ?? "", cx);
      return;
    }
    // A dialog or a menu: it knows which checkout it is about.
    if (p.mode && p.path) {
      this.target = this.items.find((i) => samePath(i.path, p.path)) ?? null;
      if (p.mode === "dispatch") this.tpl = this.tpls[0]?.name ?? null;
    }
  }

  // --- the drawing ---

  render(cx) {
    const t = theme();
    this.syncRev(cx);
    const role = this.role();
    if (role === "menu") return this.menu(t, cx);
    if (role === "sidebar") return this.sidebar(t, cx);
    if (role === "new") return this.dialog(t, cx, this.newForm(t, cx));
    if (role === "dispatch") return this.dialog(t, cx, this.dispatchForm(t, cx));
    if (role === "delete") return this.dialog(t, cx, this.deleteAsk(t, cx));
    const { live, shelf } = splitShelf(this.items, this.state.archived);
    const waiting = live.reduce((n, item) => n + item.needs, 0);
    return v_flex().id(MOD).size_full().bg(t.popover).text_color(t.foreground).text_size(S().body)
      .child(this.header(t, waiting, cx))
      .child(this.repoChips(t, cx))
      .child(this.body(t, live, shelf, cx))
      .child(this.footer(t, cx));
  }

  // A change made in one copy of the panel (a dialog, a menu) shows up in the
  // others: the shared value changes and every copy re-renders.
  syncRev(cx) {
    const rev = shared("worktrees.rev") ?? 0;
    if (rev === this.rev) return;
    this.rev = rev;
    cx.spawn(async (cx) => { await this.refresh(cx); });
  }

  changed() {
    setShared("worktrees.rev", Date.now());
  }

  // This copy is an overlay: it closes itself.
  closeSelf() {
    const overlay = props()?.overlay;
    if (overlay) closeOverlay(overlay);
  }

  // A dialog or a menu, opened from the sidebar.
  openDialog(mode, item) {
    const p = { mode };
    if (item) p.path = item.path;
    openOverlay({
      mod: MOD,
      kind: "dialog",
      props: p,
      width: mode === "dispatch" ? 560 : 520,
      height: mode === "dispatch" ? 380 : 220,
    });
  }

  // The left sidebar: the checkouts of the current repository, one narrow row
  // each, in the same shape as the spaces and the agents above them.
  sidebar(t, cx) {
    const { live, shelf } = splitShelf(this.items, this.state.archived);
    const waiting = live.reduce((n, item) => n + item.needs, 0);
    return v_flex().id("wt-sidebar").size_full().text_color(t.foreground).text_size(S().body)
      .child(this.sideHeader(t, waiting, cx))
      .child(v_flex().flex_1().min_h(0).overflow_y_scrollbar()
        .children(live.map((item) => this.sideRow(t, item, cx)))
        .when(live.length === 0, (el) => el.child(div().px(8).py(6).text_size(11.5).text_color(t.dim)
          .child(this.error ?? "这个仓库还没有 worktree")))
        .when(shelf.length > 0, (el) => el
          .child(h_flex().id("wt-shelf-head").h(24).px(8).gap(7).items_center().text_size(11)
            .text_color(t.dim).rounded(7).cursor_pointer().hover((s) => s.bg(t.hover))
            .on_click(() => { this.shelfOpen = !this.shelfOpen; cx.notify(); })
            .child(div().font_medium().child(`已归档 ${shelf.length}`))
            .child(div().flex_1())
            .child(this.shelfOpen === false ? "▸" : "▾"))
          .when(this.shelfOpen !== false, (el) => el.children(shelf.map((item) => this.sideRow(t, item, cx, true))))));
  }

  // The section head: the name, how many agents wait, and the button that
  // makes a checkout. It looks like the heads above it in the sidebar.
  sideHeader(t, waiting, cx) {
    return h_flex().id("wt-head").mt(4).h(26).px(8).gap(7).flex_none().items_center().text_size(11.5)
      .text_color(t.dim)
      .child(div().font_medium().truncate().child("工作区"))
      .when(this.repo, (el) => el.child(div().min_w(0).truncate().text_color(t.dim).child(this.repo.name)))
      .child(div().flex_1())
      .when(waiting > 0, (el) => el.child(div().id("wt-needs").px(6).h(16).rounded(4).flex_none()
        .bg(t.blocked + "26").text_size(10.5).text_color(t.blocked)
        .tooltip(`${waiting} 个 agent 在等你`).child(String(waiting))))
      .child(div().id("wt-new").px(4).rounded(4).flex_none().cursor_pointer()
        .hover((s) => s.bg(t.hover).text_color(t.foreground))
        .on_mouse_down("left", stop)
        .on_click(() => this.openDialog("new"))
        .child("+"));
  }

  // One checkout: the branch and its numbers on the first line, the path and
  // the uncommitted count on the second.
  sideRow(t, item, cx, onShelf = false) {
    const counts = aheadBehind(item);
    const dot = DOT[item.dot] ?? DOT.idle;
    const hasAgent = item.agents.length > 0;
    return v_flex().id(`wt-${item.path}`).px(8).py(5).gap(1).rounded(7).flex_none()
      .hover((s) => s.bg(t.hover)).cursor_pointer()
      .on_mouse_down("left", stop)
      .on_click(() => this.open(item))
      .child(h_flex().h(18).gap(7).items_center()
        .when(hasAgent, (el) => el.child(div().id(`wt-dot-${item.path}`).size(7).rounded_full().flex_none()
          .bg(dot.color).tooltip(dot.label)))
        .child(div().min_w(0).truncate().text_color(t.foreground).child(branchOf(item)))
        .when(item.main, (el) => el.child(div().flex_none().px(5).h(15).rounded(5).bg(t.raised)
          .text_size(10).text_color(t.muted).child("主检出")))
        .child(div().flex_1())
        .when(Boolean(counts), (el) => el.child(div().flex_none().text_size(11).text_color(t.dim).child(counts)))
        .child(this.menuButton(t, item, cx)))
      .child(h_flex().gap(8).items_center()
        .child(div().flex_1().min_w(0).truncate().text_size(10.5).text_color(t.dim)
          .tooltip(item.path).child(item.path))
        .when(item.dirty > 0, (el) => el.child(div().flex_none().text_size(10.5).text_color(t.ansi3)
          .child(`未提交 ${item.dirty}`)))
        .when(!onShelf && hasAgent, (el) => el.child(div().flex_none().text_size(10.5).text_color(t.dim)
          .child(`${item.agents.length} 个会话`))));
  }

  // The row's own menu: what a person does to a checkout.
  menuButton(t, item, cx) {
    return div().id(`wt-menu-${item.path}`).flex_none().px(4).rounded(4).cursor_pointer()
      .text_size(12).text_color(t.dim)
      .hover((s) => s.bg(t.raised).text_color(t.foreground))
      .on_mouse_down("left", stop)
      .on_click(() => openOverlay({
        mod: MOD,
        kind: "popup",
        props: { mode: "menu", path: item.path },
        width: 200,
      }))
      .child("⋯");
  }

  // The menu itself: open it, send a worker in, put it away, take it out.
  menu(t, cx) {
    const item = this.items.find((i) => samePath(i.path, (props() ?? {}).path));
    if (!item) return div();
    const entry = (id, label, action, danger = false) => h_flex().id(id).h(26).px(8).rounded(6).gap(7)
      .items_center().text_size(12).text_color(danger ? t.blocked : t.foreground)
      .hover((s) => s.bg(t.hover)).cursor_pointer()
      .on_mouse_down("left", stop)
      .on_click(() => { this.closeSelf(); action(); })
      .child(label);
    const onShelf = this.state.archived.includes(item.path);
    return v_flex().id("wt-menu").w(200).p(4).gap(2).bg(t.popover)
      .border_1().border_color(t.border).rounded(8)
      .child(entry("wt-menu-open", "打开", () => this.open(item)))
      .child(entry("wt-menu-dispatch", "派工", () => this.openDialog("dispatch", item)))
      .child(entry("wt-menu-archive", onShelf ? "取回" : "归档", () => this.archive(item, cx)))
      .child(entry("wt-menu-delete", "删除", () => this.openDialog("delete", item), true));
  }

  // A dialog: a title and what it is for.
  dialog(t, cx, body) {
    return v_flex().id("wt-dialog").size_full().p(12).gap(8).bg(t.popover)
      .text_color(t.foreground).text_size(S().body).child(body);
  }

  // The form that makes a checkout: a branch and where it goes.
  newForm(t, cx) {
    return v_flex().gap(8)
      .child(h_flex().gap(8).items_center()
        .child(div().flex_1().text_size(S().title).font_semibold().child("新建 worktree"))
        .child(div().flex_1())
      )
      .child(this.branchFields(t, cx));
  }

  // The two fields and the button: a branch name and where the checkout goes.
  branchFields(t, cx) {
    return h_flex().gap(8).items_center()
        .child(div().flex_1().h(30).px(8).flex().items_center().rounded(6)
          .border_1().border_color(t.border).bg(t.background)
          .child(Input.new(this.newBranch).flex_1().min_w(0).h_full().text_size(S().body).text_color(t.foreground)))
        .child(div().flex_1().h(30).px(8).flex().items_center().rounded(6)
          .border_1().border_color(t.border).bg(t.background)
          .child(Input.new(this.newPath).flex_1().min_w(0).h_full().text_size(S().body).text_color(t.foreground)))
        .child(this.button(t, "wt-create", "新建", () => this.create(cx), this.busy));
  }

  // The repositories on offer, as chips. Only shown when there is more than one.
  repoChips(t, cx) {
    const choices = this.repoChoices();
    if (choices.length < 2) return div();
    return h_flex().flex_none().px(8).pt(6).gap(6).items_center()
      .children(choices.map((c) => h_flex().id(`wt-repo-${c.path}`).h(21).px(8).items_center().rounded(6)
        .bg(this.repo?.root === c.path ? t.selected : t.raised)
        .text_size(S().tiny)
        .text_color(this.repo?.root === c.path ? t.foreground : t.muted)
        .cursor_pointer().hover((s) => s.bg(t.hover))
        .on_mouse_down("left", stop)
        .on_click(() => this.pickRepo(c.path, cx))
        .child(c.name)));
  }

  header(t, waiting, cx) {
    return h_flex().h(42).flex_none().px(12).gap(8).items_center().border_b(1).border_color(t.border)
      .child(div().flex_none().text_size(S().title).font_semibold().child("工作区"))
      .child(div().flex_1().min_w(0).truncate().text_size(S().small).text_color(t.muted)
        .child(this.repo ? this.repo.name : (this.error ?? "…")))
      .when(waiting > 0, (el) => el.child(div().flex_none().px(7).h(20).rounded(5).bg(t.blocked + "26")
        .text_size(S().tiny).text_color(t.blocked).child(`${waiting} 项需要你处理`)))
      .child(this.button(t, "wt-refresh", "刷新", () => this.refresh(cx), this.busy));
  }

  body(t, live, shelf, cx) {
    if (this.error && !this.repo) {
      return v_flex().flex_1().min_h(0).px(12).py(16).gap(6)
        .child(div().text_size(S().small).text_color(t.muted).child(this.error))
        .child(div().text_size(S().tiny).text_color(t.dim).child("面板只管当前仓库的 worktree"));
    }
    return v_flex().flex_1().min_h(0).overflow_y_scrollbar().px(8).py(6).gap(5)
      .children(live.map((item) => this.row(t, item, cx)))
      .when(live.length === 0, (el) => el.child(div().px(4).py(10).text_size(S().small)
        .text_color(t.dim).child("这个仓库还没有 worktree")))
      .when(shelf.length > 0, (el) => el
        .child(div().h(24).flex_none().px(4).flex().items_center().text_size(S().tiny).text_color(t.dim).child(`已归档 ${shelf.length}`))
        .children(shelf.map((item) => this.row(t, item, cx, true))));
  }

  // One checkout: its branch, its numbers, and what an agent in it is doing.
  row(t, item, cx, onShelf = false) {
    const counts = aheadBehind(item);
    const dot = DOT[item.dot] ?? DOT.idle;
    const hasAgent = item.agents.length > 0;
    return v_flex().id(`wt-${item.path}`).px(10).py(7).gap(4).rounded(8)
      .border_1().border_color(t.border).bg(t.background)
      .child(h_flex().gap(8).items_center()
        .when(hasAgent, (el) => el.child(div().id(`wt-dot-${item.path}`).size(8).rounded_full().flex_none()
          .bg(dot.color).tooltip(dot.label)))
        .child(div().flex_none().text_size(S().body).font_semibold().text_color(t.foreground)
          .child(branchOf(item)))
        .when(item.main, (el) => el.child(div().flex_none().px(6).h(18).rounded(5).bg(t.raised)
          .text_size(S().tiny).text_color(t.muted).child("主检出")))
        .child(div().flex_1())
        .child(this.button(t, `wt-open-${item.path}`, "打开", () => this.open(item)))
        .when(!onShelf, (el) => el
          .child(this.button(t, `wt-dispatch-${item.path}`, "派工", () => {
            this.target = item;
            this.mode = "dispatch";
            this.tpl = this.tpls[0]?.name ?? null;
            cx.notify();
          }))
          .child(this.button(t, `wt-archive-${item.path}`, "归档", () => this.archive(item, cx)))
          .child(this.button(t, `wt-delete-${item.path}`, "删除", () => {
            this.target = item;
            this.mode = "delete";
            cx.notify();
          })))
        .when(onShelf, (el) => el.child(this.button(t, `wt-restore-${item.path}`, "取回", () => this.archive(item, cx)))))
      .child(div().text_size(S().tiny).text_color(t.dim).truncate().tooltip(item.path).child(item.path))
      .child(h_flex().gap(10).text_size(S().tiny).text_color(t.muted)
        .when(Boolean(counts), (el) => el.child(div().text_color(t.working).child(counts)))
        .when(!item.upstream && !item.main, (el) => el.child(div().text_color(t.dim).child("无上游")))
        .when(item.dirty > 0, (el) => el.child(div().text_color(t.ansi3).child(`未提交 ${item.dirty}`)))
        .when(hasAgent, (el) => el.child(div().child(`${item.agents.length} 个会话`)))
        .when(item.locked, (el) => el.child(div().text_color(t.blocked).child("已锁定"))));
  }

  // A small text button, drawn the way the other panels draw theirs.
  button(t, id, label, action, disabled = false) {
    return h_flex().id(id).flex_none().px(8).h(21).gap(4).items_center().rounded(6)
      .bg(t.raised).text_size(S().tiny).text_color(disabled ? t.dim : t.muted)
      .when(!disabled, (el) => el.cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground)))
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { if (!disabled) action(cx); })
      .child(label);
  }

  // The bottom row: a new checkout, a dispatch form, or the delete question.
  footer(t, cx) {
    if (this.mode === "delete" && this.target) return this.deleteAsk(t, cx);
    if (this.mode === "dispatch" && this.target) return this.dispatchForm(t, cx);
    return v_flex().flex_none().border_t(1).border_color(t.border).px(10).py(8).gap(6)
      .child(this.branchFields(t, cx));
  }

  // Which template, what task, and the button that sends it.
  dispatchForm(t, cx) {
    const item = this.target;
    if (!item) return div();
    return v_flex().flex_none().gap(6)
      .child(h_flex().gap(8).items_center()
        .child(div().flex_none().text_size(S().small).font_semibold().child(`派工到 ${branchOf(item)}`))
        .child(div().flex_1())
        .child(this.button(t, "wt-cancel-dispatch", "取消", () => this.cancel(cx))))
      .child(v_flex().max_h(72).overflow_y_scrollbar().gap(4)
        .children(this.tpls.map((tpl) => h_flex().id(`wt-tpl-${tpl.name}`).h(22).px(7).gap(6).items_center()
          .rounded(6).flex_none()
          .bg(this.tpl === tpl.name ? t.selected : t.raised)
          .text_size(S().tiny)
          .text_color(this.tpl === tpl.name ? t.foreground : t.muted)
          .cursor_pointer().hover((s) => s.bg(t.hover))
          .on_mouse_down("left", stop)
          .on_click((_e, c) => { this.tpl = tpl.name; c.notify(); })
          .child(div().font_semibold().child(tpl.name))
          .child(div().text_color(t.dim).truncate().child(tpl.description ?? "")))))
      .child(h_flex().h(30).gap(6).items_center()
        .child(div().flex_1().h(30).px(8).flex().items_center().rounded(6).border_1().border_color(t.border)
          .bg(t.background)
          .child(Input.new(this.task).flex_1().min_w(0).h_full().text_size(S().small).text_color(t.foreground)))
        .child(this.button(t, "wt-send", "派工", () => this.dispatch(cx), this.busy || !this.tpl)));
  }

  // A checkout with changes in it: nothing is thrown away without a word.
  deleteAsk(t, cx) {
    const item = this.target;
    if (!item) return div();
    const dirty = item.dirty > 0;
    return v_flex().flex_none().gap(6)
      .child(div().text_size(S().small)
        .text_color(dirty ? t.ansi3 : t.foreground)
        .child(dirty ? `${branchOf(item)} 有 ${item.dirty} 处未提交改动` : `删除 ${branchOf(item)}？`))
      .child(h_flex().gap(6).items_center()
        .child(this.button(t, "wt-delete-keep", dirty ? "存到 wip 分支再删" : "删除",
          () => this.remove(item, dirty, cx), this.busy))
        .when(dirty, (el) => el.child(this.button(t, "wt-delete-force", "直接删",
          () => this.remove(item, false, cx), this.busy)))
        .child(div().flex_1())
        .child(this.button(t, "wt-delete-cancel", "取消", () => this.cancel(cx))));
  }

  // Leaves the form: closes the dialog, or goes back to the list.
  cancel(cx) {
    this.mode = "idle";
    this.target = null;
    if (props()?.overlay) {
      this.closeSelf();
      return;
    }
    cx.notify();
  }
}
