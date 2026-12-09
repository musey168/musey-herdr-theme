// The project panel: the projects a person works in, and inside each one the requirement
// list they wrote by hand.
//
// What this is: a person's list, and a list that can drive work. A requirement can be
// handed to a terminal ("派工"): the text goes into the terminal the way the 待办 panel
// pushes a plan back to an agent, the panel keeps the mark of it (which terminal, when),
// and what the agent writes back into its own session log moves the requirement on —
// 进行中 while the plan runs, 待验收 when the plan is finished.
//
// What this is not: the agent's plan. The 待办 panel (mods/todo) shows the plan codex
// writes for itself and pushes back to the agent. Here the words are the person's, and
// the way out is 派工.
//
// Data: one JSON file per project under ~/.config/herdr-app/data/projects/.
import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, TextareaState, Textarea } from "gpui-base";
import {
  run, theme, settings, focused, checking, pickFolder, home, shared, setShared,
  openOverlay, closeOverlay, watchFolder, props as blockProps,
} from "herdr";
import {
  STATUSES, STATUS_LABEL, MARK, PRIORITIES, PRIORITY_LABEL, COLORS,
  nextStatus, statusLabel, priorityLabel, normalizeStatus, normalizePriority,
  requirementProblem, projectProblem, makeRequirement, makeSnapshot, makeDispatch,
  filterRequirements, countByStatus, moveRequirement, updateRequirement,
  archiveRequirement, restoreRequirement, syncStatus, planProgress,
  dispatchPrompt, requirementPrompt, dispatchWords, ago, clock, tilde,
} from "./model.js";
import {
  dataDir, ensureDir, listProjects, listArchived, readProject, writeProject, createProject,
  readLast, writeLast, terminalInfo, codexTerminals, send, sessionLog, piLog,
  readAgentLog, logStamp,
} from "./store.js";

const MOD = "projects";
const CHANGED = "projects.changed"; // { at }: a dialog changed a project file
const NOTICE_MS = 4000;
const POLL_MS = 2000;      // how often the panel looks at the agent's log

const stop = (_e, cx) => cx.stop_propagation();
const icon = (name, size, color) => svg(`mods/${MOD}/icons/${name}.svg`).size(size).flex_none().text_color(color);
const message = (e) => String(e?.message ?? e).replace(/^Error:\s*/, "");
// Work started from render runs after the render ends: cx.notify() throws while a view renders.
const later = (cx, fn) => cx.spawn(async (cx) => { await cx.sleep(0); return fn(cx); });

function S() {
  const b = Number(settings().ui_font_size) || 13;
  return { title: b + 1, body: b, small: b - 1, tiny: b - 2 };
}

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

// One segment of the state filter: its name and how many requirements sit in it.
function segment(id, text, count, active, t, onClick) {
  return h_flex().id(id).h(26).px(9).gap(5).flex_none().items_center().rounded(6).cursor_pointer()
    .bg(active ? t.selected : t.background)
    .text_size(S().small).text_color(active ? t.foreground : t.muted)
    .when(active, (el) => el.font_semibold())
    .hover((s) => s.bg(active ? t.selected : t.hover))
    .on_mouse_down("left", stop)
    .on_click((_e, cx) => onClick(cx))
    .child(text)
    .when(count !== null, (el) => el.child(div().text_size(S().tiny).text_color(active ? t.muted : t.dim).child(String(count))));
}

// A button inside a clickable row: the click stays with the button.
function rowButton(id, name, tip, t, onClick, o = {}) {
  return iconButton(id, name, tip, t, (e, cx) => { cx.stop_propagation(); onClick(e, cx); }, o);
}

function inputBox(id, state, t, o = {}) {
  return div().id(id).h(30).px(9).flex().items_center().rounded(7).border_1()
    .when(!o.flex, (el) => el.flex_none())
    .when(Boolean(o.flex), (el) => el.flex_1().min_w(0))
    .border_color(o.error ? t.ansi1 : t.border).bg(t.background).cursor_text().on_mouse_down("left", stop)
    .child(Input.new(state).flex_1().min_w(0).h_full().text_size(o.size ?? S().body).text_color(t.foreground));
}

// The header's search field: a plain row so the input fills it.
function searchBox(id, state, t) {
  return h_flex().id(id).flex_1().min_w(100).max_w(240).h(26).px(8).items_center().rounded(7).border_1()
    .border_color(t.border).bg(t.background).cursor_text().on_mouse_down("left", stop)
    .child(Input.new(state).flex_1().min_w(0).h_full().text_size(S().small).text_color(t.foreground));
}

function textArea(id, state, t, rows = 3) {
  return div().id(id).px(8).py(6).rounded(7).border_1().border_color(t.border).bg(t.background).cursor_text()
    .on_mouse_down("left", stop)
    .child(Textarea.new(state).size_full().text_size(S().small).text_color(t.foreground));
}

const openDialog = (props, width, height) => openOverlay({ mod: MOD, kind: "dialog", width, height, props });

export default class Projects extends View {
  init(_props, cx) {
    this.role = blockProps()?.role ?? "panel";
    if (this.role !== "panel") return this.initDialog(cx);
    this.projects = null;    // the projects, newest opened first
    this.archived = [];      // the projects that were put away
    this.showArchived = false;
    this.open = null;        // the project whose requirement list is shown
    this.error = null;       // why the folder could not be read
    this.notice = null;      // { text, kind, at }
    this.busy = false;
    this.filter = "all";     // which state the list shows
    this.priority = "all";   // which urgency the list shows
    this.showArchivedReq = false;
    this.newing = false;     // the new-project form is open
    this.newForm = null;     // { mode, id, name, path, desc, color }
    this.newTried = false;   // the person pressed 建项目 and the form was not ready
    this.form = null;        // the requirement form
    this.formTried = false;  // the person pressed 加上 and the form was not ready
    this.expanded = null;   // the requirement whose detail is open
    this.left = false;       // the person walked back to the project list on purpose
    this.search = InputState.new({ placeholder: "搜索需求" });
    this.search.on("change", (_e, cx) => cx.notify());
    this.seen = null;
    this.plans = {};         // the agent's last plan, per requirement (only in memory)
    this.stamps = {};        // the log stamp we already read, per requirement
    // A check loads the mod for real and reloads it right after: a host call
    // that is still running then never settles, and Herdr reports it as a
    // stranded task. So the panel only starts its background work outside a
    // check (the todo panel does the same).
    if (checking()) return;
    cx.spawn(async (cx) => this.reload(cx));
    cx.spawn(async (cx) => this.watch(cx));
    cx.timer.every(POLL_MS, (cx) => this.poll(cx));
  }

  // The project files change when the panel writes them, and also when the person
  // edits a list by hand. Either way the panel shows what is on disk.
  async watch(cx) {
    for (;;) {
      await ensureDir();
      const w = watchFolder(dataDir());
      try { await w; } catch { await cx.sleep(5000); }
      w.cancel();
      await cx.sleep(250);
      await this.reload(cx);
    }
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

  async reload(cx) {
    try {
      this.projects = await listProjects();
      this.archived = await listArchived();
      if (!this.open && !this.left) {
        const last = await readLast();
        if (last) this.open = await readProject(last);
      }
      if (this.open) {
        const project = await readProject(this.open.id);
        if (project) this.open = project;
        else this.open = null;
      }
      this.error = null;
    } catch (e) {
      this.error = message(e);
    }
    cx.notify();
  }

  // Changes the open project: always on the copy that is on disk right now, so a write
  // from a dialog cannot be lost.
  async mutate(cx, fn) {
    if (this.busy || !this.open) return;
    this.busy = true; cx.notify();
    try {
      const fresh = await readProject(this.open.id);
      if (!fresh) throw new Error("这个项目已经不在了");
      fn(fresh);
      fresh.updatedAt = new Date().toISOString();
      await writeProject(fresh);
      this.open = fresh;
      this.projects = await listProjects();
      this.error = null;
    } catch (e) {
      this.say(cx, message(e), "error");
    } finally {
      this.busy = false; cx.notify();
    }
  }

  // ---- Projects ----

  startProject(cx, p) {
    this.newing = true;
    this.newForm = {
      mode: p ? "edit" : "new",
      id: p?.id ?? null,
      name: InputState.new({ value: p?.name ?? "", placeholder: "项目名，例如 Musey 工作台" }),
      path: InputState.new({ value: p?.path ?? (focused()?.cwd || home()), placeholder: "这个项目的目录" }),
      desc: InputState.new({ value: p?.description ?? "", placeholder: "一句话：这个项目要做什么" }),
      color: p?.color ?? COLORS[0],
    };
    for (const k of ["name", "path", "desc"]) this.newForm[k].on("submit", (_e, cx) => this.saveProject(cx));
    later(cx, (cx) => this.newForm.name.focus());
  }

  cancelProject() {
    for (const k of ["name", "path", "desc"]) this.newForm?.[k]?.release();
    this.newForm = null;
    this.newing = false;
    this.newTried = false;
  }

  async pickPath(cx) {
    try {
      const dir = await pickFolder({ prompt: "选项目目录" });
      if (dir) { this.newForm.path.set_value(dir); cx.notify(); }
    } catch (e) {
      this.say(cx, message(e), "error");
      cx.notify();
    }
  }

  async saveProject(cx) {
    if (this.busy || !this.newForm) return;
    const f = this.newForm;
    const name = f.name.value().trim(), path = f.path.value().trim();
    const desc = f.desc.value().trim(), color = f.color;
    const taken = (this.projects ?? []).filter((p) => p.id !== f.id);
    const problem = projectProblem({ name, path }, taken);
    if (problem) { this.newTried = true; this.say(cx, problem, "error"); return cx.notify(); }
    this.busy = true; cx.notify();
    try {
      if (f.mode === "edit") {
        const fresh = await readProject(f.id);
        if (!fresh) throw new Error("这个项目已经不在了");
        fresh.name = name; fresh.path = path; fresh.description = desc; fresh.color = color;
        fresh.updatedAt = new Date().toISOString();
        await writeProject(fresh);
        this.cancelProject();
        await this.reload(cx);
        this.say(cx, "项目已改好");
      } else {
        const project = await createProject({ name, path, description: desc, color });
        this.cancelProject();
        await this.reload(cx);
        this.say(cx, `已建项目 ${project.name}`);
        await this.openProject(cx, project);
      }
    } catch (e) {
      this.say(cx, message(e), "error");
    } finally {
      this.busy = false; cx.notify();
    }
  }

  async openProject(cx, project) {
    const p = await readProject(project.id);
    if (!p) { this.say(cx, "这个项目的文件读不了了", "error"); return cx.notify(); }
    p.lastOpenedAt = new Date().toISOString();
    await writeProject(p);
    await writeLast(p.id);
    this.open = p;
    this.left = false;
    this.form = null;
    this.expanded = null;
    this.filter = "all";
    this.priority = "all";
    this.showArchivedReq = false;
    this.search.set_value("");
    this.projects = await listProjects();
    cx.notify();
  }

  back(cx) {
    this.open = null;
    this.left = true;
    this.form = null;
    this.expanded = null;
    cx.notify();
  }

  // Changing the project happens in the list, where the form lives.
  editProject(cx) {
    const p = this.open;
    if (!p) return;
    this.open = null;
    this.left = true;
    this.startProject(cx, p);
    cx.notify();
  }

  async restoreProject(cx, p) {
    this.busy = true; cx.notify();
    try {
      const fresh = await readProject(p.id);
      if (!fresh) throw new Error("这个项目已经不在了");
      fresh.archivedAt = null;
      fresh.updatedAt = new Date().toISOString();
      await writeProject(fresh);
      await this.reload(cx);
      this.say(cx, `已取回 ${p.name}`);
    } catch (e) {
      this.say(cx, message(e), "error");
    } finally {
      this.busy = false; cx.notify();
    }
  }

  // ---- Requirements ----

  dropForm() {
    if (!this.form) return;
    this.form.title?.release();
    this.form.desc?.release();
    this.form.snapshot?.release();
    this.form = null;
  }

  startRequirement(cx, r) {
    this.dropForm();
    this.formTried = false;
    this.form = {
      mode: r ? "edit" : "new",
      id: r?.id ?? null,
      status: r?.status ?? "todo",
      priority: r?.priority ?? "normal",
      title: InputState.new({ value: r?.title ?? "", placeholder: "要做什么" }),
      desc: TextareaState.new({ value: r?.description ?? "", placeholder: "补充说明（可不填）", rows: 3 }),
      snapshot: TextareaState.new({ value: r?.snapshot ?? "", placeholder: "派工时交给 agent 的上下文快照（可不填，会自动生成）", rows: 4 }),
    };
    this.form.title.on("submit", (_e, cx) => this.saveRequirement(cx));
    later(cx, (cx) => this.form.title.focus());
  }

  async saveRequirement(cx) {
    if (this.busy || !this.form || !this.open) return;
    const f = this.form;
    const title = f.title.value().trim(), description = f.desc.value().trim();
    const snapshot = f.snapshot.value().trim();
    const problem = requirementProblem(title);
    if (problem) { this.formTried = true; this.say(cx, problem, "error"); return cx.notify(); }
    this.busy = true; cx.notify();
    try {
      await this.mutate(cx, (p) => {
        if (f.mode === "edit") {
          p.requirements = updateRequirement(p.requirements, f.id,
            { title, description, status: f.status, priority: f.priority, snapshot });
        } else {
          p.requirements = [...p.requirements,
            makeRequirement({ title, description, status: f.status, priority: f.priority, snapshot })];
        }
      });
      this.dropForm();
      this.say(cx, f.mode === "edit" ? "已保存" : "已加一条需求");
    } catch (e) {
      this.say(cx, message(e), "error");
    } finally {
      this.busy = false; cx.notify();
    }
  }

  async cycle(cx, r) {
    await this.setStatus(cx, r, nextStatus(r.status));
  }

  async setStatus(cx, r, status) {
    if (!this.open) return;
    const was = normalizeStatus(r.status);
    const next = normalizeStatus(status);
    if (was === next) return;
    await this.mutate(cx, (p) => {
      p.requirements = updateRequirement(p.requirements, r.id, { status: next });
      if (next === "done" && r.dispatch && !r.dispatch.done) {
        p.requirements = updateRequirement(p.requirements, r.id, { dispatch: { ...r.dispatch, done: true } });
      }
    });
    if (next === "done" && r.dispatch?.address) this.tellAgent(cx, r);
  }

  // The other end of the loop: the terminal that was given the work is told it is done.
  async tellAgent(cx, r) {
    const address = r.dispatch?.address;
    if (!address) return;
    const res = await send(address, `【需求清单】需求 ${r.id}《${r.title}》已标记完成。`);
    if (!res.ok) this.say(cx, `没通知到 agent：${res.error}`, "error");
    else this.say(cx, "已通知 agent 这条需求完成");
    cx.notify();
  }

  async move(cx, r, delta) {
    if (!this.open) return;
    await this.mutate(cx, (p) => {
      p.requirements = moveRequirement(p.requirements, r.id, delta);
    });
  }

  async archiveRequirement(cx, r) {
    await this.mutate(cx, (p) => {
      p.requirements = archiveRequirement(p.requirements, r.id);
    });
    if (this.expanded === r.id) this.expanded = null;
    this.say(cx, "已归档这条需求");
  }

  async restoreRequirement(cx, r) {
    await this.mutate(cx, (p) => {
      p.requirements = restoreRequirement(p.requirements, r.id);
    });
  }

  // Hands the requirement to the focused terminal, so the person can pass it on as they like.
  insertTerminal(cx, r) {
    const term = focused()?.terminal;
    if (!term) { this.say(cx, "先点一下终端，再插入需求", "error"); return cx.notify(); }
    run("pane.focus", { terminal: term });
    cx.write_to_clipboard(requirementPrompt(this.open, r));
    run("terminal.paste");
    this.say(cx, `已把「${r.title}」插入终端`);
    cx.notify();
  }

  // Opens the list of terminals the requirement can be handed to.
  async dispatch(cx, r) {
    if (!this.open) return;
    const focus = focused()?.terminal ?? null;
    let terminals = [];
    try {
      terminals = await codexTerminals();
    } catch (e) {
      this.say(cx, message(e), "error");
      return cx.notify();
    }
    if (focus && !terminals.some((t) => t.address === focus)) {
      terminals.unshift({ address: focus, isCodex: false, cwd: focused()?.cwd ?? "", title: "焦点终端", status: "" });
    }
    if (!terminals.length) {
      this.say(cx, "现在没有活着的终端，先开一个 Codex 终端", "error");
      return cx.notify();
    }
    openDialog({
      role: "dispatch", projectId: this.open.id, requirementId: r.id,
      title: r.title, focus, terminals,
    }, 460, 380);
  }

  // ---- The agent side of the panel ----

  // Looks at the log of every terminal a requirement was handed to, and moves the
  // requirement on when the agent did something with it.
  async poll(cx) {
    if (this.busy || !this.open) return;
    const targets = (this.open.requirements ?? []).filter((r) =>
      r.dispatch?.log && !r.dispatch.done && r.status !== "done" && r.status !== "review");
    if (!targets.length) return;
    const changes = [];
    for (const r of targets) {
      const stamp = await logStamp(r.dispatch.log);
      if (stamp && stamp === this.stamps[r.id]) continue;
      this.stamps[r.id] = stamp;
      const { plan, received } = await readAgentLog(r.dispatch.log, r.id);
      if (plan) this.plans[r.id] = plan;
      const next = syncStatus(r.status, plan, r.dispatch.at);
      const markReceived = received && !r.dispatch.received;
      if (next !== r.status || markReceived) changes.push({ id: r.id, status: next, markReceived });
    }
    if (!changes.length) return;
    await this.mutate(cx, (p) => {
      for (const c of changes) {
        const r = p.requirements.find((x) => x.id === c.id);
        if (!r) continue;
        if (c.status !== r.status) p.requirements = updateRequirement(p.requirements, c.id, { status: c.status });
        if (c.markReceived) {
          p.requirements = updateRequirement(p.requirements, c.id, { dispatch: { ...r.dispatch, received: true } });
        }
      }
    });
  }

  // ---- Dialogs ----

  initDialog(cx) {
    const p = blockProps();
    this.busy = false; this.err = null;
    if (p.role === "remove" || p.role === "dispatch") this.target = p;
  }

  close() { closeOverlay(blockProps().overlay); }

  async doArchive(cx) {
    const t = this.target;
    this.busy = true; this.err = null; cx.notify();
    try {
      if (t.kind === "project") {
        const project = await readProject(t.id);
        if (!project) throw new Error("这个项目已经不在了");
        project.archivedAt = new Date().toISOString();
        project.updatedAt = project.archivedAt;
        await writeProject(project);
      } else {
        const project = await readProject(t.projectId);
        if (!project) throw new Error("这个项目已经不在了");
        project.requirements = archiveRequirement(project.requirements, t.id);
        project.updatedAt = new Date().toISOString();
        await writeProject(project);
      }
      setShared(CHANGED, { at: Date.now() });
      this.close();
    } catch (e) {
      this.err = message(e); this.busy = false; cx.notify();
    }
  }

  // Hands the requirement to a terminal and keeps the mark of it.
  async doDispatch(cx, address) {
    const t = this.target;
    this.busy = true; this.err = null; cx.notify();
    try {
      const project = await readProject(t.projectId);
      const r = project?.requirements.find((x) => x.id === t.requirementId);
      if (!project || !r) throw new Error("这条需求已经不在了");
      const info = await terminalInfo(address);
      if (!info) throw new Error("这个终端读不到");
      if (!info.isAgent) throw new Error("这个终端跑的不是 Codex / pi，派不了工");
      const snapshot = r.snapshot?.trim() || makeSnapshot(project, r);
      const log = info.agent === "pi" ? await piLog(info.cwd) : await sessionLog(info.pid);
      const res = await send(address, dispatchPrompt(project, { ...r, snapshot }));
      if (!res.ok) throw new Error(res.error || "没送出去");
      project.requirements = updateRequirement(project.requirements, r.id, {
        snapshot,
        dispatch: makeDispatch({ address, title: info.title, cwd: info.cwd, log }),
      });
      project.updatedAt = new Date().toISOString();
      await writeProject(project);
      setShared(CHANGED, { at: Date.now() });
      this.close();
    } catch (e) {
      this.err = message(e); this.busy = false; cx.notify();
    }
  }

  // ---- Render ----

  render(cx) {
    if (this.role !== "panel") return this.renderDialog(cx);
    const change = shared(CHANGED);
    if (change?.at && change.at !== this.seen) {
      this.seen = change.at;
      later(cx, (cx) => this.reload(cx));
    }
    const t = theme();
    try {
      return v_flex().id(MOD).size_full().min_h(0).rounded(10).overflow_hidden()
        .bg(t.background).border_1().border_color(t.border).text_color(t.foreground).text_size(S().body)
        .child(this.open ? this.detail(t) : this.list(t));
    } catch (e) {
      const msg = String(e?.message ?? e);
      return v_flex().id(MOD).size_full().min_h(0).rounded(10).overflow_hidden().gap(6).p(14)
        .bg(t.background).border_1().border_color(t.border).text_color(t.foreground).text_size(S().body)
        .child(div().font_semibold().child("项目面板画不出来"))
        .child(div().text_size(S().small).text_color(t.ansi1).child(msg))
        .child(div().text_size(S().tiny).text_color(t.dim).child("改完存盘就会重画；面板的数据没有丢。"));
    }
  }

  header(t, o) {
    return h_flex().h(44).flex_none().pl(o.back ? 6 : 14).pr(8).gap(8).items_center().border_b(1).border_color(t.border)
      .children([o.back ? iconButton("back", "back", "全部项目", t, (_e, cx) => this.back(cx)) : null].filter(Boolean))
      .when(o.mark, (el) => el.child(image(`mods/${MOD}/mark.svg`).w(18).h(18).flex_none()))
      .child(div().min_w(0).truncate().text_size(S().title).font_semibold().child(o.title))
      .children(o.pills ?? [])
      .when(!o.search, (el) => el.child(div().flex_1()))
      .children([o.search].filter(Boolean))
      .children(o.actions ?? []);
  }

  noticeLine(t) {
    if (!this.notice) return null;
    const c = this.notice.kind === "error" ? t.ansi1 : t.muted;
    return div().flex_1().min_w(0).truncate().text_size(S().small).text_color(c).child(this.notice.text);
  }

  // The new-project form: a name, a folder, one line about it and a colour.
  projectForm(t) {
    const f = this.newForm;
    const problem = f ? projectProblem({ name: f.name.value().trim(), path: f.path.value().trim() },
      (this.projects ?? []).filter((p) => p.id !== f.id)) : null;
    const show = Boolean(problem) && this.newTried;
    return v_flex().mx(6).mb(6).px(10).py(8).gap(6).rounded(8).border_1().border_color(t.border).bg(t.surface)
      .child(label(f.mode === "edit" ? "改项目" : "新建项目", t))
      .child(inputBox("n-name", f.name, t, { error: show && !f.name.value().trim() }))
      .child(h_flex().gap(6).items_center()
        .child(inputBox("n-path", f.path, t, { size: S().small, flex: true }))
        .child(button("n-pick", "选目录", t, (_e, cx) => this.pickPath(cx), { icon: "folder" })))
      .child(inputBox("n-desc", f.desc, t, { size: S().small }))
      .child(h_flex().gap(6).items_center()
        .child(label("颜色", t))
        .children(COLORS.map((c) => div().id(`c-${c}`).size(16).rounded_full().cursor_pointer()
          .border_2().border_color(f.color === c ? t.foreground : "transparent").bg(c)
          .hover((s) => s.opacity(0.8)).on_mouse_down("left", stop)
          .on_click((_e, cx) => { f.color = c; cx.notify(); }))))
      .children([show ? div().text_size(S().tiny).text_color(t.ansi1).child(problem) : null].filter(Boolean))
      .child(h_flex().gap(8).items_center()
        .child(div().flex_1())
        .child(button("n-cancel", "取消", t, (_e, cx) => { this.cancelProject(); cx.notify(); }))
        .child(button("n-ok", f.mode === "edit" ? "保存" : "建项目", t,
          (_e, cx) => this.saveProject(cx), { kind: "solid", disabled: this.busy })));
  }

  projectRow(t, p, archived = false) {
    const counts = countByStatus(p.requirements);
    const dot = p.color ? div().size(8).flex_none().rounded_full().bg(p.color) : null;
    return h_flex().id(`p-${p.id}`).px(10).py(8).mx(6).gap(10).items_center().rounded(8).cursor_pointer()
      .hover((st) => st.bg(t.hover)).on_mouse_down("left", stop)
      .on_click((_e, cx) => this.openProject(cx, p))
      .child(v_flex().flex_1().min_w(0).gap(3)
        .child(h_flex().gap(6).items_center().min_w(0)
          .children([dot].filter(Boolean))
          .child(div().min_w(0).truncate().font_semibold().child(p.name))
          .children([pill(`${counts.all} 条需求`, t),
            counts.done ? pill(`完成 ${counts.done}`, t, t.done) : null].filter(Boolean)))
        .child(div().min_w(0).truncate().text_size(S().small).text_color(t.muted).child(tilde(p.path, home())))
        .child(div().text_size(S().tiny).text_color(t.dim)
          .child(archived ? `归档于 ${ago(p.archivedAt)}` : `最近打开 ${ago(p.lastOpenedAt)}`)))
      .child(rowButton(`po-${p.id}`, "folder", "打开这个项目", t, (_e, cx) => this.openProject(cx, p), { icon: 13 }))
      .child(archived
        ? rowButton(`pr-${p.id}`, "reload", "把这个项目取回来", t, (_e, cx) => this.restoreProject(cx, p), { icon: 13 })
        : rowButton(`pd-${p.id}`, "archive", "归档这个项目（需求清单留着）", t,
          (_e, cx) => openDialog({ role: "remove", kind: "project", id: p.id, name: p.name, count: counts.all }, 440, 230),
          { icon: 13 }));
  }

  list(t) {
    const projects = this.projects ?? [];
    const actions = [iconButton("reload", "reload", "重新加载", t, (_e, cx) => cx.spawn(async (cx) => this.reload(cx)))];
    if (!this.newing) actions.push(button("new", "新建", t, (_e, cx) => this.startProject(cx, null), { icon: "plus" }));
    const rows = [];
    if (this.newing && this.newForm) rows.push(this.projectForm(t));
    if (this.error) rows.push(v_flex().p(14).gap(6)
      .child(div().text_color(t.ansi1).child("读不了项目文件夹"))
      .child(div().text_size(S().small).text_color(t.muted).child(this.error)));
    else if (!this.projects) rows.push(div().p(14).text_color(t.dim).child("加载中…"));
    else if (!projects.length && !this.newing) rows.push(v_flex().p(14).gap(10)
      .child(div().text_size(S().small).text_color(t.muted).child("还没有项目。项目 = 一个本地目录 + 名字 + 一句说明，里面记你要做的事。"))
      .child(h_flex().child(button("new-empty", "新建项目", t, (_e, cx) => this.startProject(cx, null), { kind: "solid", icon: "plus" }))));
    else rows.push(...projects.map((p) => this.projectRow(t, p)));
    if (this.archived.length) {
      rows.push(h_flex().mx(6).mt(6).px(10).h(26).gap(6).items_center().cursor_pointer().rounded(6)
        .hover((st) => st.bg(t.hover)).on_mouse_down("left", stop)
        .on_click((_e, cx) => { this.showArchived = !this.showArchived; cx.notify(); })
        .child(div().text_size(S().tiny).font_semibold().text_color(t.dim).child(`已归档项目 ${this.archived.length}`))
        .child(div().text_size(S().tiny).text_color(t.dim).child(this.showArchived ? "收起" : "展开")));
      if (this.showArchived) rows.push(...this.archived.map((p) => this.projectRow(t, p, true)));
    }
    return v_flex().size_full().min_h(0)
      .child(this.header(t, { mark: true, title: "项目", actions }))
      .child(v_flex().flex_1().min_h(0).py(4).gap(2).overflow_y_scrollbar().children(rows))
      .child(h_flex().h(34).flex_none().px(14).items_center().border_t(1).border_color(t.border)
        .child(this.noticeLine(t) ?? div().flex_1().text_size(S().small).text_color(t.dim)
          .child("点一个项目，打开它的需求清单")));
  }

  // The requirement form: the same one for a new line and for an edit.
  requirementForm(t) {
    const f = this.form;
    const problem = requirementProblem(f.title.value());
    const show = Boolean(problem) && this.formTried;
    return v_flex().mx(6).mb(6).px(10).py(8).gap(6).rounded(8).border_1().border_color(t.border).bg(t.surface)
      .child(label(f.mode === "edit" ? "改这条需求" : "加一条需求", t))
      .child(inputBox("r-title", f.title, t, { error: show }))
      .child(textArea("r-desc", f.desc, t, 3))
      .child(h_flex().gap(4).items_center().flex_wrap()
        .child(div().flex_none().text_size(S().tiny).font_semibold().text_color(t.dim).child("状态"))
        .children(STATUSES.map((s) => segment(`rs-${s}`, STATUS_LABEL[s], null, f.status === s, t,
          (cx) => { f.status = s; cx.notify(); }))))
      .child(h_flex().gap(4).items_center()
        .child(div().flex_none().text_size(S().tiny).font_semibold().text_color(t.dim).child("优先级"))
        .children(PRIORITIES.map((s) => segment(`rp-${s}`, PRIORITY_LABEL[s], null, f.priority === s, t,
          (cx) => { f.priority = s; cx.notify(); }))))
      .child(label("上下文快照", t))
      .child(textArea("r-snap", f.snapshot, t, 4))
      .children([show ? div().text_size(S().tiny).text_color(t.ansi1).child(problem) : null].filter(Boolean))
      .child(h_flex().gap(8).items_center()
        .child(div().flex_1())
        .child(button("r-cancel", "取消", t, (_e, cx) => { this.dropForm(); cx.notify(); }))
        .child(button("r-save", f.mode === "edit" ? "保存" : "加上", t,
          (_e, cx) => this.saveRequirement(cx), { kind: "solid", disabled: this.busy })));
  }

  // The open detail of one requirement: its words, its state, and what the agent did.
  requirementDetail(t, r) {
    const plan = this.plans[r.id];
    const progress = planProgress(plan);
    const dispatch = r.dispatch;
    return v_flex().mx(6).mb(2).px(10).py(8).gap(6).rounded(8).border_1().border_color(t.border).bg(t.surface)
      .child(h_flex().gap(4).items_center().flex_wrap()
        .child(div().flex_none().text_size(S().tiny).font_semibold().text_color(t.dim).child("状态"))
        .children(STATUSES.map((s) => segment(`ds-${r.id}-${s}`, STATUS_LABEL[s], null,
          normalizeStatus(r.status) === s, t, (cx) => this.setStatus(cx, r, s)))))
      .child(h_flex().gap(4).items_center()
        .child(div().flex_none().text_size(S().tiny).font_semibold().text_color(t.dim).child("优先级"))
        .children(PRIORITIES.map((s) => segment(`dp-${r.id}-${s}`, PRIORITY_LABEL[s], null,
          normalizePriority(r.priority) === s, t, (cx) => this.setPriority(cx, r, s)))))
      .children([r.description
        ? v_flex().gap(2).child(label("说明", t)).child(div().text_size(S().small).text_color(t.muted).child(r.description))
        : null].filter(Boolean))
      .child(v_flex().gap(2)
        .child(label("上下文快照", t))
        .child(div().text_size(S().small).text_color(t.muted)
          .child(r.snapshot || "派工时会自动生成：项目路径 + 需求正文。")))
      .child(v_flex().gap(2)
        .child(label("派工", t))
        .child(div().text_size(S().small).text_color(dispatch ? t.foreground : t.dim)
          .child(dispatch
            ? `${dispatchWords(dispatch)}｜目录 ${tilde(dispatch.cwd, home())}`
            : "还没派出去。派工会把这条需求连同快照贴进一个 Codex 终端，之后 agent 的计划会回写状态。"))
        .when(dispatch && plan, (el) => el.child(div().text_size(S().tiny).text_color(t.dim)
          .child(`agent 计划：${progress.done}/${progress.total} 完成`))))
      .children((plan?.steps ?? []).slice(0, 6).map((s) => h_flex().gap(6).items_center()
        .child(div().flex_none().text_size(S().tiny).text_color(s.status === "completed" ? t.done : t.muted)
          .child(s.status === "completed" ? "✓" : s.status === "in_progress" ? "◐" : "○"))
        .child(div().flex_1().min_w(0).text_size(S().tiny).text_color(t.muted).child(s.step))))
      .child(h_flex().gap(8).items_center().flex_wrap()
        .child(button("rd-edit", "编辑", t, (_e, cx) => this.startRequirement(cx, r), { icon: "edit" }))
        .child(button("rd-send", dispatch ? "重新派工" : "派工", t, (_e, cx) => this.dispatch(cx, r), { icon: "send" }))
        .child(button("rd-paste", "插入终端", t, (_e, cx) => this.insertTerminal(cx, r)))
        .child(div().flex_1())
        .child(button("rd-arch", "归档", t, (_e, cx) => this.archiveRequirement(cx, r))));
  }

  async setPriority(cx, r, priority) {
    await this.mutate(cx, (p) => {
      p.requirements = updateRequirement(p.requirements, r.id, { priority: normalizePriority(priority) });
    });
  }

  requirementRow(t, r, first, last) {
    const color = r.status === "done" ? t.done : r.status === "in_progress" ? t.working
      : r.status === "blocked" ? t.ansi1 : r.status === "review" ? t.ansi3 : t.border;
    const words = dispatchWords(r.dispatch);
    const open = this.expanded === r.id;
    return v_flex().id(`r-${r.id}`).px(10).py(8).mx(6).gap(3).rounded(8)
      .hover((st) => st.bg(t.hover))
      .child(h_flex().gap(8).items_center()
        .child(div().id(`r-dot-${r.id}`).size(14).flex_none().rounded(4).border_1().border_color(color)
          .when(r.status !== "todo", (el) => el.bg(color))
          .cursor_pointer().tooltip(`点一下换状态（现在：${statusLabel(r.status)}）`)
          .on_mouse_down("left", stop)
          .on_click((_e, cx) => this.cycle(cx, r))
          .child(div().text_size(S().tiny).text_color(r.status === "todo" ? t.muted : t.background).child(MARK[r.status])))
        .child(div().flex_1().min_w(0).truncate().font_semibold().cursor_pointer()
          .text_color(r.status === "done" ? t.dim : t.foreground)
          .on_mouse_down("left", stop)
          .on_click((_e, cx) => { this.expanded = open ? null : r.id; cx.notify(); })
          .tooltip(open ? "收起详情" : "点标题看详情")
          .child(r.title))
        .child(rowButton(`ru-${r.id}`, "up", "往上挪一条", t, (_e, cx) => this.move(cx, r, -1), { disabled: !first, icon: 13 }))
        .child(rowButton(`rd-${r.id}`, "down", "往下挪一条", t, (_e, cx) => this.move(cx, r, 1), { disabled: !last, icon: 13 }))
        .when(r.archivedAt,
          (el) => el.child(rowButton(`rr-${r.id}`, "reload", "把这条需求取回来", t, (_e, cx) => this.restoreRequirement(cx, r), { icon: 13 })))
        .when(!r.archivedAt,
          (el) => el.child(rowButton(`rs-${r.id}`, "send", r.dispatch ? "再派一次工" : "派工：贴进一个 Codex 终端",
            t, (_e, cx) => this.dispatch(cx, r), { color: t.ansi2, icon: 13 })))
        .child(rowButton(`re-${r.id}`, "edit", "改这条需求", t, (_e, cx) => this.startRequirement(cx, r), { icon: 13 })))
      .children([r.description
        ? div().text_size(S().small).text_color(t.muted).child(r.description) : null].filter(Boolean))
      .child(h_flex().gap(6).items_center().min_w(0)
        .children([pill(PRIORITY_LABEL[normalizePriority(r.priority)], t,
            normalizePriority(r.priority) === "urgent" ? t.ansi1 : t.muted),
          pill(STATUS_LABEL[normalizeStatus(r.status)], t, color)])
        .child(div().flex_1().min_w(0).truncate().text_size(S().tiny).text_color(t.dim)
          .child(words ? `· ${words}` : ""))
        .child(div().flex_none().text_size(S().tiny).text_color(t.dim).child(clock(r.updatedAt))))
      .when(open, (el) => el.child(this.requirementDetail(t, r)));
  }

  detail(t) {
    const p = this.open;
    const counts = countByStatus(p.requirements);
    const q = this.search.value().trim();
    const shown = filterRequirements(p.requirements, {
      status: this.filter, query: q, priority: this.priority, archived: this.showArchivedReq,
    });
    const rows = [];
    if (this.form) rows.push(this.requirementForm(t));
    if (!p.requirements.length) rows.push(v_flex().p(14).gap(10)
      .child(div().text_size(S().small).text_color(t.muted).child("这个项目还没有需求。需求是你手写给这个项目要做的事。"))
      .child(h_flex().child(button("req-empty", "加一条需求", t, (_e, cx) => this.startRequirement(cx, null), { kind: "solid", icon: "plus" }))));
    else if (!shown.length) rows.push(div().p(14).text_color(t.dim).child(this.showArchivedReq ? "没有归档的需求" : "没有符合条件的需求"));
    else rows.push(...shown.map((r, i) => this.requirementRow(t, r, i === 0, i === shown.length - 1)));
    const archivedCount = p.requirements.filter((r) => r.archivedAt).length;
    return v_flex().size_full().min_h(0)
      .child(this.header(t, { back: true, title: p.name, search: searchBox("search", this.search, t),
        actions: [iconButton("p-edit", "edit", "改这个项目", t, (_e, cx) => this.editProject(cx))] }))
      .child(div().flex_none().px(14).py(6).gap(2)
        .child(h_flex().gap(6).items_center()
          .child(div().flex_none().text_size(S().tiny).font_semibold().text_color(t.accent).child("需求清单"))
          .child(div().min_w(0).truncate().text_size(S().tiny).text_color(t.dim).child(tilde(p.path, home()))))
        .children([p.description ? div().text_size(S().tiny).text_color(t.muted).child(p.description) : null].filter(Boolean)))
      .child(h_flex().flex_none().px(10).py(6).gap(4).items_center().flex_wrap()
        .children([["all", "全部"], ...STATUSES.map((s) => [s, STATUS_LABEL[s]])].map(([key, name]) =>
          segment(`f-${key}`, name, counts[key], this.filter === key, t, (cx) => { this.filter = key; cx.notify(); })))
      )
      .child(h_flex().flex_none().px(10).gap(4).items_center()
        .child(div().flex_none().text_size(S().tiny).font_semibold().text_color(t.dim).child("优先级"))
        .children([["all", "全部"], ...PRIORITIES.map((s) => [s, PRIORITY_LABEL[s]])].map(([key, name]) =>
          segment(`pf-${key}`, name, null, this.priority === key, t, (cx) => { this.priority = key; cx.notify(); })))
        .child(div().flex_1())
        .child(div().id("f-arch").flex_none().h(26).px(8).flex().items_center().rounded(6).cursor_pointer()
          .bg(this.showArchivedReq ? t.selected : t.background).text_size(S().tiny)
          .text_color(this.showArchivedReq ? t.foreground : t.dim)
          .hover((s) => s.bg(this.showArchivedReq ? t.selected : t.hover))
          .on_mouse_down("left", stop)
          .on_click((_e, cx) => { this.showArchivedReq = !this.showArchivedReq; cx.notify(); })
          .child(`已归档 ${archivedCount}`)))
      .child(v_flex().flex_1().min_h(0).py(4).gap(2).overflow_y_scrollbar().children(rows))
      .child(h_flex().h(38).flex_none().px(10).gap(8).items_center().border_t(1).border_color(t.border)
        .child(this.noticeLine(t) ?? div().flex_1().text_size(S().small).text_color(t.dim)
          .child("人写的需求，派工后由 agent 的计划回写状态"))
        .when(!this.form, (el) => el.child(button("req-add", "加需求", t, (_e, cx) => this.startRequirement(cx, null), { icon: "plus" }))));
  }

  dialog(t, title, sub, body, buttons) {
    return v_flex().size_full().min_h(0).text_size(S().body).text_color(t.foreground)
      .child(v_flex().px(18).pt(16).pb(10).gap(3).flex_none()
        .child(div().text_size(S().title + 1).font_semibold().child(title))
        .children([sub ? div().text_size(S().small).text_color(t.muted).child(sub) : null].filter(Boolean)))
      .child(v_flex().flex_1().min_h(0).px(18).gap(8).children(body.filter(Boolean)))
      .child(h_flex().h(54).flex_none().px(18).gap(8).items_center()
        .child(this.err ? div().flex_1().min_w(0).text_size(S().small).text_color(t.ansi1).child(this.err) : div().flex_1())
        .children(buttons.filter(Boolean)));
  }

  renderDialog(cx) {
    const t = theme(), p = blockProps();
    const cancel = button("cancel", "取消", t, () => this.close(), { disabled: this.busy });
    if (p.role === "remove") {
      const go = (_e, cx) => cx.spawn(async (cx) => this.doArchive(cx));
      const project = p.kind === "project";
      return this.dialog(t, project ? `归档项目 ${p.name}？` : `归档需求「${p.name}」？`, null,
        [div().text_size(S().small).text_color(t.muted).child(project
          ? `项目会从列表里收起来，它的 ${p.count} 条需求清单原样留着，随时能取回来。`
          : "这条需求会从清单里收起来。清单是手写的，收起来就不会弄丢。")],
        [cancel, button("archive", this.busy ? "正在归档…" : "归档", t, go, { kind: "solid", disabled: this.busy })]);
    }
    if (p.role === "dispatch") {
      const terminals = Array.isArray(p.terminals) ? p.terminals : [];
      const rows = terminals.map((term) => h_flex().id(`d-${term.address}`).px(10).py(8).gap(8).items_center().rounded(8)
        .cursor_pointer().hover((st) => st.bg(t.hover)).on_mouse_down("left", stop)
        .on_click((_e, cx) => cx.spawn(async (cx) => this.doDispatch(cx, term.address)))
        .child(div().flex_none().px(6).py(1).rounded(5).text_size(S().tiny)
          .bg(term.isCodex || term.isPi ? t.selected : t.raised).text_color(term.isCodex || term.isPi ? t.foreground : t.muted)
          .child(term.isPi ? "pi" : term.isCodex ? "Codex" : "普通终端"))
        .child(v_flex().flex_1().min_w(0).gap(2)
          .child(div().min_w(0).truncate().text_size(S().small).font_semibold()
            .child(term.title || term.address))
          .child(div().min_w(0).truncate().text_size(S().tiny).text_color(t.dim)
            .child(`${term.address} · ${tilde(term.cwd, home())}`)))
        .children([term.status ? pill(term.status === "working" ? "干活中" : "空闲", t,
            term.status === "working" ? t.working : t.muted) : null,
          p.focus === term.address ? pill("焦点", t, t.accent) : null].filter(Boolean)));
      const go = (_e, cx) => cx.spawn(async (cx) => this.doDispatch(cx, p.focus));
      return this.dialog(t, "派给哪个终端？", `需求：${p.title ?? ""}`, [
        rows.length
          ? v_flex().gap(2).children(rows)
          : div().text_size(S().small).text_color(t.muted).child("现在没有活着的终端。先开一个 Codex 终端，再回来派工。"),
        p.focus ? div().text_size(S().tiny).text_color(t.dim)
          .child("点上面一行就派给那个终端；也可以直接派给焦点终端。") : null,
      ], [cancel, p.focus ? button("dispatch-focus", "派给焦点终端", t, go, { kind: "solid", disabled: this.busy }) : null]);
    }
    return div();
  }
}
