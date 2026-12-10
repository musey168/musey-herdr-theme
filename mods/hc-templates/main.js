// The prompt templates beside your agents: list, view, edit, add, duplicate and remove the
// prompts you paste into a chat box (~/.config/herdr-core/prompts, and <repo>/.musey/prompts
// for the ones that belong to one project).
// The panel (props.role "panel", the default) is the list; "toggle" is the tab-bar button that
// shows or hides the layout's "hc-templates-panel" node; the dialogs are "create" and "remove".
// A dialog does its own work while it stays open (its tasks end when it closes), then tells the
// panel through shared state which template to show.
import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, TextareaState, Textarea, EditorState, Editor } from "gpui-base";
import { run, theme, settings, layout, spaces, focused, shared, setShared, openOverlay, closeOverlay, props as blockProps, checking, watchFolder, home } from "herdr";
import { field, serializeTemplate, nameProblem, copyName, promptStarter, promptBase, groupEntries, scopeOf, scopeValue, placeholders, SCOPE_GLOBAL, SCOPE_PROJECT, UNCATEGORIZED, tilde, oneLine, splitDescription, promptText } from "./model.js";
import { loadPrompts, save, create, remove, move, projectPromptsDir, promptsDir } from "./store.js";

const MOD = "hc-templates";
const PANEL = "hc-templates-panel"; // the layout node the toggle shows and hides
const CHANGED = "hc-templates.changed"; // { at, select }: a dialog changed the folder
const NOTICE_MS = 4000;

const stop = (_e, cx) => cx.stop_propagation();
const icon = (name, size, color) => svg(`mods/${MOD}/icons/${name}.svg`).size(size).flex_none().text_color(color);
const message = (e) => String(e?.message ?? e).replace(/^Error:\s*/, "");
// Work started from render runs after the render ends: cx.notify() throws while a view renders.
const later = (cx, fn) => cx.spawn(async (cx) => { await cx.sleep(0); return fn(cx); });

// The groups the user folded away, kept in localStorage.
const collapsedKey = "hc-templates.groups.prompts";
function readCollapsed() {
  try { return new Set(JSON.parse(localStorage.getItem(collapsedKey) ?? "[]")); }
  catch { return new Set(); }
}
function writeCollapsed(set) {
  try { localStorage.setItem(collapsedKey, JSON.stringify([...set])); } catch { /* no storage */ }
}

function S() {
  const b = Number(settings().ui_font_size) || 13;
  return { title: b + 1, body: b, small: b - 1, tiny: b - 2 };
}
const mono = () => settings().font_family || "Menlo";

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) { const f = find(child, id); if (f) return f; }
  return null;
}

// The shown space when it is on this computer (templates and their terminals are local).
function localSpace() {
  const s = spaces().find((x) => x.active) ?? null;
  return s && !s.machine ? s : null;
}
// Where to look for the project: the focused terminal's own directory, then the space's.
const workDir = () => focused()?.cwd ?? localSpace()?.folder ?? null;

const openDialog = (props, width, height) => openOverlay({ mod: MOD, kind: "dialog", width, height, props });

// ---- Small parts ----

function pill(text, t, color) {
  return div().flex_none().px(6).py(1).rounded(5).bg(t.selected).text_size(S().tiny).text_color(color ?? t.muted).child(text);
}

function iconButton(id, name, tip, t, onClick, o = {}) {
  return h_flex().id(id).size(o.size ?? 26).flex_none().justify_center().items_center().rounded(6).cursor_pointer()
    .when(Boolean(o.disabled), (el) => el.opacity(0.4))
    .hover((s) => s.bg(t.hover)).on_mouse_down("left", stop)
    .on_click((e, cx) => { if (!o.disabled) onClick(e, cx); })
    .tooltip(tip).child(icon(name, o.icon ?? 14, o.color ?? t.muted));
}

function button(id, label, t, onClick, o = {}) {
  const solid = o.kind === "solid", danger = o.kind === "danger";
  const bg = solid ? t.solid : danger ? t.ansi1 : t.raised;
  const fg = solid ? t.solid_foreground : danger ? t.background : t.foreground;
  return h_flex().id(id).h(28).px(12).gap(6).flex_none().items_center().justify_center().rounded(7)
    .bg(bg).text_color(fg).text_size(S().small).font_semibold()
    .when(!solid && !danger, (el) => el.border_1().border_color(t.border))
    .when(Boolean(o.disabled), (el) => el.opacity(0.45))
    .when(!o.disabled, (el) => el.cursor_pointer().hover((s) => s.opacity(0.88)))
    .on_mouse_down("left", stop)
    .on_click((e, cx) => { if (!o.disabled) onClick(e, cx); })
    .children([o.icon ? icon(o.icon, 12, fg) : null, label].filter(Boolean));
}

function label(text, t) {
  return div().flex_none().text_size(S().tiny).font_semibold().text_color(t.dim).child(text.toUpperCase());
}

// One of two choices: the picked one is filled, the other is quiet.
function choice(id, text, active, t, onClick, o = {}) {
  return h_flex().id(id).h(24).px(10).gap(6).flex_none().items_center().justify_center().rounded(6).cursor_pointer()
    .bg(active ? t.selected : t.background)
    .text_size(S().small).text_color(active ? t.foreground : t.muted)
    .when(active, (el) => el.font_semibold())
    .when(Boolean(o.disabled), (el) => el.opacity(0.45))
    .hover((s) => s.bg(active ? t.selected : t.hover))
    .on_mouse_down("left", stop)
    .on_click((_e, cx) => { if (!o.disabled) onClick(cx); })
    .child(text);
}

// A button inside a clickable row: the click stays with the button.
function rowButton(id, name, tip, t, onClick, o = {}) {
  return iconButton(id, name, tip, t, (e, cx) => { cx.stop_propagation(); onClick(e, cx); }, o);
}

function inputBox(id, state, t, o = {}) {
  return div().id(id).h(30).px(9).flex().flex_none().items_center().rounded(7).border_1()
    .border_color(o.error ? t.ansi1 : t.border).bg(t.background).cursor_text().on_mouse_down("left", stop)
    .child(Input.new(state).flex_1().min_w(0).h_full().text_size(o.size ?? S().body).text_color(t.foreground)
      .when(Boolean(o.mono), (el) => el.font_family(mono())));
}

// The header's search field: a plain row so the input fills it.
function searchBox(id, state, t) {
  return h_flex().id(id).flex_1().min_w(120).max_w(280).h(26).px(8).items_center().rounded(7).border_1()
    .border_color(t.border).bg(t.background).cursor_text().on_mouse_down("left", stop)
    .child(Input.new(state).flex_1().min_w(0).h_full().text_size(S().small).text_color(t.foreground));
}

// ---- The tab-bar button ----

function toggle() {
  const t = theme(), node = find(layout(), PANEL), on = node && !node.hidden;
  return h_flex().size_full().pr(10).items_center().bg(t.chrome).border_b(1).border_color(t.border)
    .child(h_flex().id("toggle-hc-templates").h(26).px(8).gap(5).flex_none().items_center().rounded(6)
      .text_size(12).bg(on ? t.selected : t.chrome).text_color(on ? t.foreground : t.muted)
      .hover((s) => s.bg(t.hover)).on_mouse_down("left", stop)
      .on_click(() => run("layout.toggle", { id: PANEL }))
      .child(image(`mods/${MOD}/mark.svg`).w(16).h(16).flex_none()).child("模板"));
}

export default class Templates extends View {
  init(_props, cx) {
    this.role = blockProps()?.role ?? "panel";
    if (this.role === "toggle") return;
    if (this.role !== "panel") return this.initDialog(cx);
    this.prompts = null;    // loadPrompts(): entries, exists
    this.projectDir = null; // <repo root>/.musey/prompts, when a repo is in sight
    this.sel = null;        // the open template's name, or null for the list
    this.form = null;       // the open template's inputs
    this.promptError = null;// the prompts folder couldn't be read
    this.notice = null;     // { text, kind, at }
    this.busy = false;
    this.stale = false;     // the open template changed on disk while it had edits
    this.searchPrompts = InputState.new({ placeholder: "搜索提示词" });
    this.searchPrompts.on("change", (_e, cx) => cx.notify());
    this.collapsed = readCollapsed();
    this.seen = shared(CHANGED)?.at ?? 0;
    this.wasHidden = true;
    if (checking()) return;
    cx.spawn(async (cx) => this.reload(cx));
    cx.spawn(async (cx) => this.watch(cx));
  }

  // Reloads whenever the templates folder, or the folder its links point into, changes.
  async watch(cx) {
    for (;;) {
      const dirs = [promptsDir()];
      if (this.projectDir) dirs.push(this.projectDir);
      const watches = dirs.map((d) => watchFolder(d));
      try { await Promise.race(watches); } catch { await cx.sleep(10000); }
      for (const w of watches) w.cancel();
      await cx.sleep(250);
      await this.reload(cx);
    }
  }

  async reload(cx, select) {
    try {
      this.projectDir = await projectPromptsDir(workDir());
      this.prompts = await loadPrompts(this.projectDir);
      this.promptError = null;
    } catch (e) {
      this.promptError = message(e);
    }
    if (select !== undefined) this.sel = select;
    const entry = this.entry();
    if (this.sel && !entry) { this.sel = null; this.dropForm(); }
    else if (entry && (!this.form || this.form.entry.name !== entry.name || select !== undefined)) this.fill(entry);
    else if (entry && this.form && entry.text !== this.form.entry.text) {
      if (this.dirty()) this.stale = true;
      else this.fill(entry);
    }
    cx.notify();
  }

  entry() {
    return this.sel ? this.entries().find((e) => e.name === this.sel) ?? null : null;
  }

  // The prompts on show.
  entries() {
    return this.prompts?.entries ?? [];
  }

  searchState() {
    return this.searchPrompts;
  }

  dropForm() {
    if (!this.form) return;
    for (const k of ["name", "description", "group", "args", "command", "body"]) this.form[k]?.release();
    this.form = null;
  }

  // The group names the prompts already use, for the 分类 field's placeholder.
  groupNames() {
    const names = new Set();
    for (const e of this.entries()) {
      const g = field(e.parsed, "group").trim();
      if (g) names.add(g);
    }
    return [...names].sort((a, b) => a.localeCompare(b));
  }

  // Puts the template's values in fresh inputs (from init, a task or a click, never render).
  fill(entry) {
    this.dropForm();
    this.stale = false;
    const t = theme(), p = entry.parsed;
    const known = this.groupNames();
    this.form = {
      entry,
      scope: scopeOf(p),
      name: InputState.new({ value: entry.name, placeholder: "name" }),
      description: InputState.new({ value: field(p, "description"), placeholder: "这段提示词做什么，什么时候用" }),
      group: InputState.new({ value: field(p, "group"), placeholder: known.length
        ? `分类，留空则归入${UNCATEGORIZED}（已有：${known.join("、")}）`
        : `分类，留空则归入${UNCATEGORIZED}` }),
      args: InputState.new({ value: field(p, "args"), placeholder: "$1、$ARGUMENTS、${1:-default}" }),
      command: InputState.new({ value: field(p, "command"), placeholder: "留空则插入下面的正文全文" }),
      body: EditorState.new({ language: "markdown", value: p.body, soft_wrap: true, line_numbers: false, folding: false,
        font_family: mono(), font_size: 12,
        syntax: { keyword: t.ansi5, string: t.ansi2, comment: t.dim, function: t.ansi4, type: t.ansi3, number: t.ansi1, constant: t.ansi6, punctuation: t.muted } }),
    };
    for (const k of ["name", "description", "group", "args", "command", "body"]) this.form[k].on("change", (_e, cx) => cx.notify());
  }

  values() {
    const f = this.form;
    return {
      name: f.name.value().trim(),
      description: oneLine(f.description.value()),
      group: oneLine(f.group.value()),
      scope: f.scope,
      args: oneLine(f.args.value()),
      command: oneLine(f.command.value()),
      body: f.body.value(),
    };
  }

  dirty() {
    if (!this.form) return false;
    const v = this.values(), e = this.form.entry, p = e.parsed;
    return v.name !== e.name || v.description !== field(p, "description") || v.group !== field(p, "group")
      || v.command !== field(p, "command") || v.body !== p.body
      || v.scope !== scopeOf(p) || v.args !== field(p, "args");
  }

  // A line in the footer that leaves by itself; problems stay twice as long.
  say(cx, text, kind = "info") {
    const at = Date.now();
    this.notice = { text, kind, at };
    cx.spawn(async (cx) => {
      await cx.sleep(kind === "error" ? NOTICE_MS * 2 : NOTICE_MS);
      if (this.notice?.at === at) { this.notice = null; cx.notify(); }
    });
  }

  open(name) {
    this.sel = name;
    const e = this.entry();
    if (e) this.fill(e);
  }

  back() { this.sel = null; this.dropForm(); this.stale = false; }

  async saveForm(cx) {
    if (this.busy || !this.form) return;
    const e = this.form.entry, v = this.values();
    const problem = nameProblem(v.name, this.entries().map((x) => x.name), e.name);
    if (problem) { this.say(cx, problem, "error"); return cx.notify(); }
    // The folder a prompt belongs to: the project's own, or the global one.
    const dir = v.scope === SCOPE_PROJECT ? this.projectDir : promptsDir();
    if (!dir) { this.say(cx, "项目分区不可用：找不到仓库根", "error"); return cx.notify(); }
    this.busy = true; cx.notify();
    try {
      const text = serializeTemplate(e.parsed, { ...v, scope: scopeValue(e.parsed, v.scope) }, v.body);
      if (v.name !== e.name || dir !== e.dir) {
        await move(e, dir, v.name, text);
      } else await save(e, text);
      this.say(cx, v.name !== e.name ? `已重命名为 ${v.name}`
        : dir !== e.dir ? (dir === promptsDir() ? "已移到全局模板" : "已移到项目模板") : "已保存");
      await this.reload(cx, v.name);
    } catch (err) {
      const m = message(err);
      const changed = /stale|match|changed|磁盘/i.test(m);
      this.say(cx, changed ? "已变更，先刷新后再保存。" : m, "error");
      if (changed) this.stale = true;
    } finally {
      this.busy = false; cx.notify();
    }
  }

  editorPane(entry) {
    if (!localSpace() || !focused()?.pane) return;
    run("pane.split", { direction: "right", argv: ["sh", "-c", 'exec ${VISUAL:-${EDITOR:-vi}} "$1"', MOD, entry.real] });
  }

  render(cx) {
    if (this.role === "toggle") return toggle();
    if (this.role !== "panel") return this.renderDialog(cx);
    const t = theme();

    const change = shared(CHANGED);
    if (change?.at && change.at !== this.seen) {
      this.seen = change.at;
      later(cx, (cx) => this.reload(cx, change.select ?? null));
    }
    const node = find(layout(), PANEL), shownNow = !node?.hidden;
    if (shownNow && this.wasHidden && !checking()) later(cx, (cx) => this.reload(cx));
    this.wasHidden = !shownNow;

    const entry = this.entry();
    return v_flex().id("hc-templates").size_full().min_h(0).rounded(10).overflow_hidden()
      .bg(t.background).border_1().border_color(t.border).text_color(t.foreground).text_size(S().body)
      .child(entry && this.form ? this.renderDetail(t, entry, node) : this.renderList(t, node));
  }

  header(t, node, lead, actions) {
    const search = lead.search ?? null;
    return h_flex().h(44).flex_none().pl(lead.back ? 6 : 14).pr(8).gap(8).items_center().border_b(1).border_color(t.border)
      .children([lead.back ? iconButton("back", "back", "全部提示词", t, (_e, cx) => { this.back(); cx.notify(); }) : null,
        lead.mark ? image(`mods/${MOD}/mark.svg`).w(18).h(18).flex_none() : null].filter(Boolean))
      .child(div().min_w(0).truncate().text_size(S().title).font_semibold().child(lead.title))
      .children(lead.pills ?? [])
      .when(!search, (el) => el.child(div().flex_1()))
      .children([search].filter(Boolean))
      .children(actions)
      .when(Boolean(node), (el) => el.child(iconButton("close", "close", "隐藏", t, () => run("layout.hide", { id: PANEL }))));
  }

  noticeLine(t) {
    if (!this.notice) return null;
    const c = this.notice.kind === "error" ? t.ansi1 : t.muted;
    return div().flex_1().min_w(0).truncate().text_size(S().small).text_color(c).child(this.notice.text);
  }

  // A description in two lines: what it does (trimmed to fit) and when to use it (whole).
  description(desc, t) {
    const parts = splitDescription(desc);
    if (!parts.when) return div().max_h(36).overflow_hidden().text_size(S().small).text_color(t.muted).child(desc || "没有描述");
    return v_flex().gap(2)
      .child(div().max_h(36).overflow_hidden().text_size(S().small).text_color(t.dim).child(parts.what))
      .child(div().text_size(S().small).text_color(t.muted).child(parts.when));
  }

  // A prompt row inserts its text into the focused terminal; the title opens the detail page.
  promptRows(t, shown) {
    return shown.map((e) => h_flex().id(`prow-${e.name}`).px(10).py(8).mx(6).gap(10).items_start().rounded(8).cursor_pointer()
      .hover((st) => st.bg(t.hover))
      .drag_paths([e.path])
      .tooltip("点击插入到终端 · 拖进终端插入路径")
      .on_click((_ev, cx) => this.insertPrompt(cx, e))
      .child(v_flex().flex_1().min_w(0).gap(3)
        .child(h_flex().gap(6).items_center().min_w(0)
          .child(div().min_w(0).truncate().font_semibold().cursor_pointer()
            .on_mouse_down("left", stop)
            .on_click((_ev, cx) => { cx.stop_propagation(); this.open(e.name); cx.notify(); })
            .tooltip("查看并编辑")
            .child(e.name))
          .children([e.broken ? pill("失效链接", t, t.ansi1) : null].filter(Boolean)))
        .child(this.description(field(e.parsed, "description"), t)))
      .child(rowButton(`ins-${e.name}`, "copy", "插入到终端", t, (_e, cx) => this.insertPrompt(cx, e), { color: t.ansi2, icon: 12 })));
  }

  // Puts a prompt's text into the focused terminal: hand the keyboard back to it, then paste.
  insertPrompt(cx, entry) {
    const text = promptText(entry.parsed);
    if (!text) { this.say(cx, "这个提示词没有正文", "error"); return cx.notify(); }
    const term = focused()?.terminal;
    if (!term) { this.say(cx, "先点一下终端，再插入提示词", "error"); return cx.notify(); }
    run("pane.focus", { terminal: term });
    cx.write_to_clipboard(text);
    run("terminal.paste");
    const holes = placeholders(text);
    this.say(cx, holes.length ? `已插入，占位符 ${holes.join(" / ")} 需要你替换` : `已把「${entry.name}」插入终端`);
    cx.notify();
  }

  // The header of one group: its name, how many prompts it holds, and the fold arrow.
  groupHeader(t, name, count, open) {
    return h_flex().id(`group-${name}`).px(10).py(6).mx(6).gap(8).items_center().rounded(8).cursor_pointer()
      .hover((st) => st.bg(t.hover)).on_mouse_down("left", stop)
      .on_click((_e, cx) => { this.toggleGroup(name); cx.notify(); })
      .child(div().flex_none().text_size(S().small).text_color(t.dim).child(open ? "▾" : "▸"))
      .child(div().min_w(0).truncate().font_semibold().text_size(S().small).child(name))
      .child(div().flex_none().text_size(S().tiny).text_color(t.dim).child(String(count)));
  }

  // Which folder a prompt belongs to: the global one, or this project's.
  scopeChoice(t, scope, onPick) {
    const noProject = !this.projectDir;
    return h_flex().gap(6).items_center()
      .children([
        choice("scope-global", "全局", scope === SCOPE_GLOBAL, t, (cx) => onPick(SCOPE_GLOBAL, cx)),
        choice("scope-project", "此项目", scope === SCOPE_PROJECT, t, (cx) => onPick(SCOPE_PROJECT, cx), { disabled: noProject }),
      ])
      .children([noProject ? div().text_size(S().tiny).text_color(t.dim).child("找不到仓库根，放不进项目") : null].filter(Boolean));
  }

  toggleGroup(name) {
    const set = this.collapsed;
    if (set.has(name)) set.delete(name);
    else set.add(name);
    writeCollapsed(set);
  }

  // The header of one section: the project's templates or the global ones.
  sectionHeader(t, name, count) {
    return h_flex().id(`section-${name}`).px(10).py(6).mx(6).gap(8).items_center().border_b_1().border_color(t.border)
      .child(div().min_w(0).truncate().font_semibold().text_size(S().body).child(name))
      .child(div().flex_none().text_size(S().tiny).text_color(t.dim).child(String(count)));
  }

  // A section with nothing in it: gray words, and a way to write the first one.
  emptyNote(t, text, withButton) {
    return h_flex().px(16).py(10).gap(10).items_center()
      .child(div().flex_1().min_w(0).text_size(S().small).text_color(t.dim).child(text))
      .children([withButton ? button("new-empty", "新建", t, () => openDialog({ role: "create", mode: "new" }, 480, 560), { kind: "solid", icon: "plus" }) : null].filter(Boolean));
  }

  // The prompts: the project's own templates first, then the global ones, each with its groups.
  promptSections(t, shown) {
    const q = this.searchState().value().trim();
    const rows = [];
    for (const s of [{ key: SCOPE_PROJECT, label: "项目模板" }, { key: SCOPE_GLOBAL, label: "全局模板" }]) {
      if (s.key === SCOPE_PROJECT && !this.projectDir) continue;
      const items = shown.filter((e) => e.scope === s.key);
      if (q && items.length === 0) continue; // a search shows only the sections it hits
      rows.push(this.sectionHeader(t, s.label, items.length));
      if (items.length === 0) {
        rows.push(this.emptyNote(t, s.key === SCOPE_PROJECT ? "还没有项目提示词" : "还没有全局提示词", s.key === SCOPE_GLOBAL));
        continue;
      }
      for (const [name, groupItems] of groupEntries(items)) {
        const open = q ? true : !this.collapsed.has(name);
        rows.push(this.groupHeader(t, name, groupItems.length, open));
        if (open) rows.push(...this.promptRows(t, groupItems));
      }
    }
    return rows;
  }

  renderList(t, node) {
    const entries = this.entries();
    const q = this.searchState().value().trim().toLowerCase();
    const shown = q ? entries.filter((e) => e.name.toLowerCase().includes(q)
      || field(e.parsed, "description").toLowerCase().includes(q)) : entries;
    const where = this.projectDir
      ? `${tilde(promptsDir(), home())} · ${tilde(this.projectDir, home())}`
      : tilde(promptsDir(), home());
    const rows = this.promptSections(t, shown);
    const rowsBox = () => v_flex().id("rows").flex_1().min_h(0).py(4).gap(2).overflow_y_scrollbar().children(rows);
    const actions = [iconButton("reload", "reload", "重新加载", t, (_e, cx) => cx.spawn(async (cx) => this.reload(cx)))];
    actions.push(button("new", "新建", t, () => openDialog({ role: "create", mode: "new" }, 480, 560), { icon: "plus" }));
    return v_flex().size_full().min_h(0)
      .child(this.header(t, node, { mark: true, title: "提示词模板", search: searchBox("search", this.searchState(), t) }, actions))
      .child(div().flex_none().px(14).py(6).truncate().text_size(S().tiny).text_color(t.dim).child(where))
      .children([!this.projectDir
        ? div().flex_none().px(14).pb(6).truncate().text_size(S().tiny).text_color(t.dim)
          .child("项目模板不可用：当前目录不在 Git 仓库里，找不到仓库根")
        : null].filter(Boolean))
      .child(this.promptError
        ? v_flex().p(14).gap(6).child(div().text_color(t.ansi1).child("读不了提示词目录"))
          .child(div().text_size(S().small).text_color(t.muted).child(this.promptError))
        : !this.prompts ? div().p(14).text_color(t.dim).child("加载中…")
        : entries.length === 0
          ? rowsBox()
        : shown.length === 0
          ? div().p(14).text_color(t.dim).child("没有匹配的提示词")
          : rowsBox())
      .child(h_flex().h(34).flex_none().px(14).items_center().border_t(1).border_color(t.border)
        .child(this.noticeLine(t) ?? div().flex_1().text_size(S().small).text_color(t.dim)
          .child("点条目插入终端 · 点标题查看并编辑 · 拖进终端插入路径")));
  }

  renderDetail(t, entry, node) {
    const f = this.form, dirty = this.dirty();
    const name = f.name.value().trim();
    const nameErr = name !== entry.name ? nameProblem(name, this.entries().map((x) => x.name), entry.name) : null;
    const local = Boolean(localSpace());
    const actions = [
      iconButton("d-copy", "copy", "复制一份", t, () => openDialog({ role: "create", mode: "copy", from: entry.name }, 460, 300)),
      iconButton("d-edit", "edit", local && focused()?.pane ? "在终端旁边的 $EDITOR 里打开文件" : "在这台电脑上显示一个空间来打开", t,
        () => this.editorPane(entry), { disabled: !local || !focused()?.pane }),
      iconButton("d-remove", "trash", "删除", t, () => openDialog({ role: "remove", name: entry.name }, 460, 240), { color: t.ansi1 }),
    ];
    return v_flex().size_full().min_h(0)
      .child(this.header(t, node, { back: true, title: entry.name,
        pills: [entry.link ? icon("link", 12, t.dim) : null].filter(Boolean) }, actions))
      .child(div().flex_none().px(14).py(6).truncate().text_size(S().tiny).text_color(t.dim).child(tilde(entry.real ?? entry.path, home())))
      .children([this.stale ? h_flex().mx(14).mb(6).px(10).py(6).gap(8).items_center().rounded(7).bg(t.selected)
        .child(div().flex_1().text_size(S().small).child("这个提示词在磁盘上被改过了。"))
        .child(button("stale-reload", "加载", t, (_e, cx) => { const e = this.entry(); if (e) this.fill(e); cx.notify(); })) : null].filter(Boolean))
      .child(v_flex().flex_1().min_h(0).px(14).pb(10).gap(6)
        .child(label("名称", t)).child(inputBox("f-name", f.name, t, { error: Boolean(nameErr) }))
        .children([nameErr ? div().text_size(S().tiny).text_color(t.ansi1).child(nameErr) : null].filter(Boolean))
        .child(label("描述", t)).child(inputBox("f-desc", f.description, t, { size: S().small }))
        .child(label("分类", t)).child(inputBox("f-group", f.group, t, { size: S().small }))
        .children([
          label("参数提示", t),
          inputBox("f-args", f.args, t, { size: S().small }),
          label("范围", t),
          this.scopeChoice(t, f.scope, (s, cx) => { f.scope = s; cx.notify(); }),
        ].filter(Boolean))
        .child(label("插入正文", t)).child(inputBox("f-cmd", f.command, t, { size: S().small }))
        .child(h_flex().pt(4).items_center().child(label("提示词正文", t)).child(div().flex_1())
          .child(div().text_size(S().tiny).text_color(t.dim).child("插进对话框的正文")))
        .child(div().id("f-body").flex_1().min_h(120).flex().rounded(7).border_1().border_color(t.border).bg(t.surface).overflow_hidden()
          .on_mouse_down("left", stop).child(Editor.new(f.body).flex_1().min_h(0))))
      .child(h_flex().h(46).flex_none().px(14).gap(8).items_center().border_t(1).border_color(t.border)
        .child(this.noticeLine(t) ?? div().flex_1().text_size(S().small).text_color(t.dim).child(dirty ? "有未保存的改动" : ""))
        .child(button("revert", "还原", t, (_e, cx) => { this.fill(entry); cx.notify(); }, { disabled: !dirty || this.busy }))
        .child(button("save", this.busy ? "保存中…" : "保存", t, (_e, cx) => cx.spawn(async (cx) => this.saveForm(cx)), { kind: "solid", disabled: !dirty || this.busy || Boolean(nameErr) })));
  }

  // ---- Dialogs ----

  initDialog(cx) {
    const p = blockProps();
    this.busy = false; this.err = null;
    this.projectDir = null;
    // The project's own prompt folder needs the repo root of the focused terminal.
    if (!checking()) cx.spawn(async (cx) => {
      this.projectDir = await projectPromptsDir(workDir());
      if (p.role === "create" && p.mode === "copy") {
        // A copy's free name needs the folder; it replaces the first guess once read.
        const list = await loadPrompts(this.projectDir).catch(() => null);
        if (list) {
          this.nameIn.set_value(copyName(p.from, list.entries.map((e) => e.name)));
          const from = list.entries.find((e) => e.name === p.from);
          if (from?.scope) this.scope = from.scope;
        }
      }
      cx.notify();
    });
    if (p.role === "create") {
      this.nameIn = InputState.new({ placeholder: "名称，例如 commit-message", value: p.mode === "copy" ? `${p.from}-copy` : "" });
      this.descIn = InputState.new({ placeholder: "这段提示词做什么，什么时候用" });
      this.argsIn = InputState.new({ placeholder: "$1、$ARGUMENTS、${1:-default}" });
      this.bodyIn = TextareaState.new({ placeholder: "插进对话框的正文", rows: 8, value: promptStarter() });
      this.scope = SCOPE_GLOBAL;
      for (const input of [this.nameIn, this.descIn]) input.on("submit", (_e, cx) => { if (!this.busy) cx.spawn(async (cx) => this.doCreate(cx)); });
      if (!checking()) later(cx, () => this.nameIn.focus());
    }
  }

  close() { closeOverlay(blockProps().overlay); }

  async doCreate(cx) {
    const p = blockProps(), name = this.nameIn.value().trim();
    this.busy = true; this.err = null; cx.notify();
    try {
      const dir = this.scope === SCOPE_PROJECT ? (this.projectDir ?? await projectPromptsDir(workDir())) : promptsDir();
      if (!dir) throw new Error("项目分区不可用：找不到仓库根");
      const s = await loadPrompts(this.projectDir), taken = s.entries.map((e) => e.name);
      const problem = nameProblem(name, taken);
      if (problem) throw new Error(problem);
      let text;
      if (p.mode === "copy") {
        const from = s.entries.find((e) => e.name === p.from);
        if (!from) throw new Error(`${p.from} 已经不在了`);
        text = serializeTemplate(from.parsed, { name, description: field(from.parsed, "description"), group: field(from.parsed, "group"), scope: scopeValue(from.parsed, this.scope), args: field(from.parsed, "args"), command: field(from.parsed, "command") }, from.parsed.body);
      } else {
        text = serializeTemplate(promptBase(), { name, description: oneLine(this.descIn.value()), group: "", scope: this.scope === SCOPE_PROJECT ? SCOPE_PROJECT : "", args: oneLine(this.argsIn.value()), command: "" }, this.bodyIn.value());
      }
      await create(name, text, dir);
      setShared(CHANGED, { at: Date.now(), select: name });
      this.close();
    } catch (e) { this.err = message(e); this.busy = false; cx.notify(); }
  }

  async doRemove(cx) {
    const p = blockProps();
    this.busy = true; this.err = null; cx.notify();
    try {
      const list = await loadPrompts(this.projectDir ?? await projectPromptsDir(workDir()));
      const e = list.entries.find((x) => x.name === p.name);
      if (e) await remove(e);
      setShared(CHANGED, { at: Date.now(), select: null });
      this.close();
    } catch (e) { this.err = message(e); this.busy = false; cx.notify(); }
  }

  dialog(t, title, sub, body, buttons) {
    return v_flex().size_full().min_h(0).text_size(S().body).text_color(t.foreground)
      .child(v_flex().px(18).pt(16).pb(10).gap(3).flex_none()
        .child(div().text_size(S().title + 1).font_semibold().child(title))
        .children([sub ? div().text_size(S().small).text_color(t.muted).child(sub) : null].filter(Boolean)))
      .child(v_flex().flex_1().min_h(0).px(18).gap(8).children(body.filter(Boolean)))
      .child(h_flex().h(54).flex_none().px(18).gap(8).items_center()
        .child(this.err ? div().flex_1().min_w(0).text_size(S().small).text_color(t.ansi1).child(this.err) : div().flex_1())
        .children(buttons));
  }

  // The prompt body in the new-prompt dialog: a plain text area.
  bodyBox(t) {
    return div().id("c-body").flex_1().min_h(120).p(8).rounded(7).border_1().border_color(t.border).bg(t.background).cursor_text().on_mouse_down("left", stop)
      .child(Textarea.new(this.bodyIn).size_full().text_size(S().small).text_color(t.foreground));
  }

  renderDialog(_cx) {
    const t = theme(), p = blockProps();
    const cancel = button("cancel", "取消", t, () => this.close(), { disabled: this.busy });
    if (p.role === "create") {
      const copy = p.mode === "copy";
      const go = (_e, cx) => cx.spawn(async (cx) => this.doCreate(cx));
      return this.dialog(t, copy ? `复制 ${p.from}` : "新建提示词",
        copy ? "内容一样，只是换了个名字。"
          : "起手模板：先写清这段提示词干什么用、什么时候用。",
        [label("名称", t), inputBox("c-name", this.nameIn, t),
          label("范围", t),
          this.scopeChoice(t, this.scope, (s, cx) => { this.scope = s; cx.notify(); }),
          copy ? null : label("描述", t), copy ? null : inputBox("c-desc", this.descIn, t, { size: S().small }),
          !copy ? label("参数提示", t) : null,
          !copy ? inputBox("c-args", this.argsIn, t, { size: S().small }) : null,
          !copy ? label("正文", t) : null,
          !copy ? this.bodyBox(t) : null].filter(Boolean),
        [cancel, button("create", this.busy ? "创建中…" : copy ? "复制一份" : "新建", t, go, { kind: "solid", disabled: this.busy })]);
    }
    if (p.role === "remove") {
      const go = (_e, cx) => cx.spawn(async (cx) => this.doRemove(cx));
      return this.dialog(t, `删除 ${p.name}？`, null,
        [div().text_size(S().small).text_color(t.muted)
          .child(`这会删除提示词文件夹里的 ${p.name}.md。这里无法撤销。`)],
        [cancel, button("remove", this.busy ? "正在删除…" : "删除", t, go, { kind: "danger", disabled: this.busy })]);
    }
    return div();
  }
}
