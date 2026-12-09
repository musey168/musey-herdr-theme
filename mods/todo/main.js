// The plan of the agent in the focused terminal, and the human's edit of it.
//
// The plan is the agent's own: codex writes it into its session log as a tool call, and the
// panel reads that log (see store.js). The panel never writes there, so a human edit lives in
// the panel's own file next to the app's mod data, and the panel tells the running agent about
// it with hc send. The agent then rewrites its plan and the panel shows the agent's plan again.
//
// The project's own ledger (docs/需求台账.md, docs/TODO.md) is the second source: what is not
// done yet for the whole project. It is read only. The human edits those files; the panel
// shows the result.
import { View, div } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { theme, settings, focused, notify, checking } from "herdr";
import { shownPlan, editedPlan, nudgeMessage, sameSteps, pickThread, MARK, userStep, canRemove, headerParts, groupLedger } from "./model.js";
import { terminalInfo, screenSessionIds, openSessionId, threadRows, logStamp, readPlan, readPiSession, piSessionFor, readOverlay, writeOverlay, send, ledgerRoot, ledgerStamp, readLedger } from "./store.js";

const MOD = "todo";
const POLL_MS = 1500;
const INDEX_MS = 15000;
const VISIBLE = 6;

const stop = (_e, cx) => cx.stop_propagation();

function S() {
  const b = Number(settings().ui_font_size) || 13;
  return { title: b + 1, body: b, small: b - 1, tiny: b - 2 };
}

export default class Todo extends View {
  init(_props, cx) {
    this.address = null;      // the terminal the panel follows
    this.info = null;        // { cwd, task, title } of that terminal
    this.thread = null;      // the session of that terminal: { source, path, title }
    this.plan = null;        // { steps, explanation, seq }: the agent's own plan
    this.overlay = null;     // the human's edit, until the agent catches up with it
    this.stamp = null;       // the log's mtime and size, to skip re-reading it
    this.error = null;       // why there is no plan
    this.busy = false;       // a nudge is on its way
    this.indexAt = 0;        // when the thread index was read last
    this.expanded = false;   // whether a long plan is unfolded
    this.ledger = { root: null, items: [] };  // the project's open work
    this.ledgerStamp = null; // the ledger files' mtime and size
    this.open = new Set();   // the ledger items the human unfolded
    this.add = InputState.new({ placeholder: "加一条会话计划，回车发送" });
    this.add.on("submit", (_e, cx) => this.addStep(cx));
    if (checking()) return;
    cx.spawn(async (cx) => this.reload(cx));
    cx.timer.every(POLL_MS, (cx) => this.poll(cx));
  }

  // The plan of the terminal in focus: its thread's log, and the human's edit of that plan.
  async reload(cx) {
    const address = focused()?.terminal ?? null;
    this.address = address;
    if (!address) {
      this.info = null; this.thread = null; this.plan = null; this.overlay = null;
      this.error = null; this.stamp = null;
      await this.loadLedger(cx, null);
      return cx.notify();
    }
    this.info = await terminalInfo(address);
    this.overlay = await readOverlay(address);
    await this.loadLedger(cx, this.info?.cwd || focused()?.cwd);
    if (!this.info?.agent) {
      this.thread = null; this.plan = null; this.stamp = null;
      this.error = "当前终端不是 Codex / pi，没有计划";
      this.hint = null;
      return cx.notify();
    }
    await this.readIndex(cx, true);
    cx.notify();
  }

  // The session of the terminal in focus. codex is found through its own thread index, pi
  // through the session log in its folder; the match is read now and then, and when the session
  // changes (a new one in the same terminal) the plan starts over with the new log.
  async readIndex(cx, force) {
    if (!this.address) return;
    const now = Date.now();
    if (!force && now - this.indexAt < INDEX_MS) return;
    this.indexAt = now;
    const thread = this.info?.agent === "pi" ? await this.piThread() : await this.codexThread();
    if (!thread) {
      this.thread = null;
      this.plan = null; this.stamp = null;
      this.error = this.info ? "没认到这个会话" : null;
      this.hint = "面板不猜：认不出是谁的会话，就不显示别人的待办";
      return;
    }
    this.error = null;
    this.hint = null;
    const changed = this.thread?.path !== thread.path;
    // Always take the fresh match. No match means no panel: it does not guess whose todo this is.
    this.thread = thread;
    if (!changed) return;
    this.stamp = await logStamp(thread.path);
    this.plan = await this.readPlanOf(thread.path);
    await this.settle(cx);
    cx.notify();
  }

  // The codex thread of the terminal: its own index, its open log, the id on its screen.
  async codexThread() {
    const rows = await threadRows();
    const sessionId = await openSessionId(this.info?.pid);
    const ids = await screenSessionIds(this.address);
    const row = pickThread(rows, { task: this.info?.task, cwd: this.info?.cwd, ids, sessionId });
    if (!row) return null;
    return { source: "codex", path: row.rollout_path, title: row.title };
  }

  // The pi session of the terminal: the log in its folder whose first message is its task.
  async piThread() {
    const path = await piSessionFor(this.info?.cwd, this.info?.task);
    if (!path) return null;
    const session = await readPiSession(path);
    return { source: "pi", path, title: session?.name || session?.firstUser || "" };
  }

  // The plan a log holds, whichever agent wrote it.
  async readPlanOf(path) {
    if (this.thread?.source !== "pi") return await readPlan(path);
    const session = await readPiSession(path);
    if (!session?.todos) return null;
    return { steps: session.todos.steps, explanation: "", seq: session.todos.seq };
  }

  // Cheap refresh: the log only changes when the agent writes to it.
  async poll(cx) {
    try {
      const address = focused()?.terminal ?? null;
      if (address !== this.address) { await this.reload(cx); return; }
      await this.readIndex(cx, false);
      await this.pollLedger(cx);
      if (!this.thread) return;
      const stamp = await logStamp(this.thread.path);
      if (stamp === this.stamp) return;
      this.stamp = stamp;
      const plan = await this.readPlanOf(this.thread.path);
      if (plan) this.plan = plan;
      await this.settle(cx);
      cx.notify();
    } catch (e) {
      this.error = String(e?.message ?? e);
      cx.notify();
    }
  }

  // The agent caught up with the human's edit. The human's copy stays only to remember which
  // steps the human added, so the panel can keep marking them.
  async settle(cx) {
    if (!this.overlay || !this.plan) return;
    if (this.overlay.settled) return;
    if (!sameSteps(this.plan.steps, this.overlay.steps)) return;
    const settled = { ...this.overlay, settled: true, baseSeq: this.plan.seq, at: Date.now() };
    await writeOverlay(this.address, settled);
    this.overlay = settled;
    cx.notify();
  }

  // The project ledger: the open requirements and the unchecked items of the TODO list.
  // The files are read only; the human edits them outside the panel.
  async loadLedger(cx, cwd) {
    const root = await ledgerRoot(cwd);
    this.ledger = await readLedger(root);
    this.ledgerStamp = await ledgerStamp(root);
    cx.notify();
  }

  // The ledger files change outside the panel: the human edits them.
  async pollLedger(cx) {
    const stamp = await ledgerStamp(this.ledger?.root);
    if (stamp === this.ledgerStamp) return;
    this.ledger = await readLedger(this.ledger?.root);
    this.ledgerStamp = stamp;
    cx.notify();
  }

  // Unfold a ledger item: it shows where the entry came from.
  toggleLedger(key, cx) {
    if (this.open.has(key)) this.open.delete(key);
    else this.open.add(key);
    cx.notify();
  }

  // A human edit: keep it in the panel's file, then tell the agent about it.
  async edit(cx, steps) {
    if (!this.address) return;
    const overlay = { steps, baseSeq: this.plan?.seq ?? 0, at: Date.now() };
    await writeOverlay(this.address, overlay);
    this.overlay = overlay;
    cx.notify();
    await this.push(cx);
  }

  // Sends the plan the panel shows to the running agent, so it can call update_plan with it.
  async push(cx) {
    if (!this.address || !this.overlay) return;
    this.busy = true; cx.notify();
    const r = await send(this.address, nudgeMessage(this.overlay.steps, this.thread?.source === "pi" ? "todo" : "update_plan"));
    this.busy = false;
    this.overlay = { ...this.overlay, sent: r.ok, error: r.ok ? null : r.error };
    if (!r.ok) notify({ title: "待办没有回灌成功", body: r.error, level: "warning" });
    cx.notify();
  }

  async addStep(cx) {
    const text = this.add.value().trim();
    if (!text) return;
    const steps = [...this.shown().steps, userStep(text)];
    this.add.set_value("");
    await this.edit(cx, steps);
  }

  // What the panel shows: the human's edit while it waits, the agent's plan otherwise.
  shown() {
    const shown = shownPlan(this.plan, this.overlay);
    if (shown) return shown;
    return { steps: [], pending: false, conflict: false };
  }

  // Mark a step done, or take the mark off.
  toggleDone(cx, index) {
    const steps = this.shown().steps;
    const current = steps[index]?.status ?? "pending";
    const next = current === "completed" ? "pending" : "completed";
    cx.spawn(async (cx) => this.edit(cx, editedPlan(steps, index, next)));
  }

  // The agent wrote a new plan after the human's edit: send the edit again.
  async resend(cx) {
    if (!this.overlay) return;
    this.overlay = { ...this.overlay, baseSeq: this.plan?.seq ?? this.overlay.baseSeq };
    await writeOverlay(this.address, this.overlay);
    cx.notify();
    await this.push(cx);
  }

  drop(cx, index) {
    const steps = this.shown().steps.filter((_s, i) => i !== index);
    cx.spawn(async (cx) => this.edit(cx, steps));
  }

  render(cx) {
    const t = theme();
    return v_flex().id(MOD).size_full().min_h(0).rounded(10).overflow_hidden()
      .bg(t.background).border_1().border_color(t.border).text_color(t.foreground).text_size(S().body)
      .child(this.header(t))
      .child(this.body(t))
      .child(this.footer(t));
  }

  header(t) {
    const shown = this.shown();
    const done = shown.steps.filter((s) => s.status === "completed").length;
    const parts = headerParts(done, shown.steps.length, this.sessionTitle());
    const ledger = this.ledger?.items?.length ?? 0;
    const syncing = this.overlay && !this.overlay.settled;
    return h_flex().h(40).flex_none().px(12).gap(8).items_center().border_b(1).border_color(t.border)
      .child(div().flex_none().text_size(S().title).font_semibold().child(parts.label))
      .child(div().flex_1().min_w(0).truncate().text_size(S().small).text_color(t.muted)
        .child(`会话 ${parts.count} · 项目账 ${ledger} 条 · ${parts.title}`))
      .when(Boolean(syncing), (el) => el.child(div().flex_none().text_size(S().tiny)
        .text_color(this.overlay.sent ? t.done : t.working)
        .child(this.overlay.sent ? "已回灌" : "待回灌")));
  }

  // The panel follows the terminal in focus, so the header names the session it reads.
  sessionTitle() {
    const title = (this.thread?.title ?? "").trim();
    const usable = /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(title) ? "" : title;
    return usable || (this.info?.title ?? "").trim();
  }

  body(t) {
    return v_flex().flex_1().min_h(0).overflow_y_scrollbar().px(6).py(6).gap(4)
      .child(this.planSection(t))
      .child(this.ledgerSection(t));
  }

  // The first source: the plan of the agent in the focused terminal. The human may edit it,
  // and the edit goes back to the agent.
  planSection(t) {
    const shown = this.shown();
    const hidden = Math.max(0, shown.steps.length - VISIBLE);
    const list = this.expanded ? shown.steps : shown.steps.slice(0, VISIBLE);
    const note = this.planNote(t);
    return v_flex().flex_none().gap(2)
      .child(this.planLabel(t))
      .when(note, (el) => el.child(note))
      .children(list.map((s, i) => this.row(t, s, i)))
      .when(hidden > 0 && !this.expanded, (el) => el.child(this.fold(t, `展开其余 ${hidden} 条`)))
      .when(hidden > 0 && this.expanded, (el) => el.child(this.fold(t, "收起")))
      .when(shown.conflict, (el) => el.child(this.conflictNote(t)));
  }

  // The second source: the project's own ledger. Read only: the human edits the files.
  ledgerSection(t) {
    const items = this.ledger?.items ?? [];
    const groups = groupLedger(items);
    return v_flex().flex_none().gap(2)
      .child(this.sectionLabel(t, "项目账"))
      .child(this.note(t, "只读 · 账本是唯一真相源，改 docs/需求台账.md / docs/TODO.md", t.dim))
      .when(!items.length, (el) => el.child(this.note(t, "没找到项目账（docs/需求台账.md）", t.dim)))
      .children(groups.map((g) => this.ledgerGroup(t, g)));
  }

  // The name of a source: the panel shows two of them, so they must not blur into one.
  sectionLabel(t, text) {
    return h_flex().h(22).flex_none().px(6).items_center().gap(6)
      .child(div().text_size(S().small).font_semibold().text_color(t.foreground).child(text));
  }

  // The plan's heading, with the agent that wrote it: the two sources must not blur into one.
  planLabel(t) {
    return h_flex().h(22).flex_none().px(6).gap(6).items_center()
      .child(div().flex_none().text_size(S().small).font_semibold().text_color(t.foreground).child("会话计划"))
      .when(Boolean(this.thread), (el) => el.child(this.sourceTag(t)));
  }

  // Which agent wrote this plan.
  sourceTag(t) {
    const source = this.thread?.source;
    if (!source) return null;
    return this.tag(t, source === "pi" ? "pi 会话" : "codex 会话");
  }

  // Why there is no plan: the panel says it instead of showing an empty box.
  planNote(t) {
    if (!this.address) return this.note(t, "当前没有选中的终端");
    if (this.error) {
      const hint = this.hint;
      return v_flex().gap(1)
        .child(this.note(t, this.error))
        .when(Boolean(hint), (el) => el.child(this.note(t, hint, t.dim)));
    }
    if (!this.shown().steps.length) {
      return this.note(t, "该 agent 未上报计划", t.dim, "agent 调用 update_plan 时，这里会显示它的计划");
    }
    return null;
  }

  // One section of the ledger: the items of one chapter of one file.
  ledgerGroup(t, group) {
    return v_flex().flex_none().gap(1).mt(2)
      .child(h_flex().h(20).flex_none().px(6).gap(6).items_center()
        .child(div().flex_1().min_w(0).truncate().text_size(S().tiny).text_color(t.muted)
          .child(group.section || "（无章节）"))
        .child(div().flex_none().text_size(S().tiny).text_color(t.dim).child(group.file)))
      .children(group.items.map((item) => this.ledgerRow(t, item)));
  }

  // One ledger entry: read only. Clicking it shows where the entry came from.
  ledgerRow(t, item) {
    const running = /进行中|调研中/.test(item.status);
    const key = `${item.file}:${item.line}`;
    const open = this.open.has(key);
    const title = `${item.id ? `${item.id} ` : ""}${item.title}`;
    return v_flex().flex_none()
      .child(h_flex().h(26).px(6).gap(6).flex_none().items_center().rounded(7)
        .hover((st) => st.bg(t.hover)).cursor_pointer()
        .on_mouse_down("left", stop)
        .on_click((_e, cx) => this.toggleLedger(key, cx))
        .child(div().w(12).flex_none().text_size(S().small)
          .text_color(running ? t.working : t.dim).child(running ? "◐" : "○"))
        .when(Boolean(item.id), (el) => el.child(div().flex_none().text_size(S().tiny)
          .text_color(t.dim).child(item.id)))
        .child(div().flex_1().min_w(0).truncate().text_size(S().small).text_color(t.foreground)
          .child(item.title).tooltip(`${title}\n${item.file}:${item.line} · ${item.status}`))
        .child(this.tag(t, item.status)))
      .when(open, (el) => el.child(this.ledgerDetail(t, item)));
  }

  // Where the entry came from: the file and the line, so the human can jump to it.
  ledgerDetail(t, item) {
    const note = item.note ? `${item.note.slice(0, 120)}${item.note.length > 120 ? "…" : ""}` : "";
    return v_flex().px(6).py(4).gap(1).rounded(7).bg(t.raised)
      .child(div().text_size(S().tiny).text_color(t.muted)
        .child(`${item.section || ""} ${item.id || ""} ${item.status}`.trim()))
      .child(div().text_size(S().tiny).text_color(t.foreground)
        .child(`${item.path}:${item.line}`))
      .when(Boolean(note), (el) => el.child(div().text_size(S().tiny).text_color(t.dim).child(note)));
  }

  // A long plan is folded: only the first steps are shown until it is unfolded.
  fold(t, label) {
    return h_flex().h(22).flex_none().items_center().justify_center().text_size(S().tiny)
      .text_color(t.dim).cursor_pointer().hover((st) => st.text_color(t.foreground))
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { this.expanded = !this.expanded; cx.notify(); })
      .child(label);
  }

  // The agent wrote a new plan after the human's edit: the agent's plan is shown, and the edit
  // can be sent again.
  conflictNote(t) {
    return h_flex().px(6).py(6).gap(8).items_center().rounded(7).bg(t.raised)
      .child(div().flex_1().min_w(0).text_size(S().tiny).text_color(t.ansi1)
        .child("agent 改了计划，你改的那版还没同步"))
      .child(div().flex_none().px(8).h(22).flex().items_center().rounded(6).text_size(S().tiny)
        .text_color(t.foreground).bg(t.selected).cursor_pointer().hover((st) => st.opacity(0.88))
        .on_mouse_down("left", stop)
        .on_click((_e, cx) => this.resend(cx))
        .child("重发我的修改"));
  }

  row(t, step, index) {
    const done = step.status === "completed";
    const color = step.status === "in_progress" ? t.working : done ? t.done : t.dim;
    return h_flex().id(`todo-${index}`).h(28).px(6).gap(8).flex_none().items_center().rounded(7)
      .hover((st) => st.bg(t.hover))
      .child(div().id(`todo-dot-${index}`).w(14).flex_none().text_size(S().small).text_color(color)
        .cursor_pointer().tooltip(done ? "点一下取消完成" : "点一下标记完成")
        .on_mouse_down("left", stop)
        .on_click((_e, cx) => this.toggleDone(cx, index))
        .child(MARK[step.status] ?? MARK.pending))
      .child(div().flex_1().min_w(0).text_size(S().small)
        .text_color(done ? t.dim : t.foreground)
        .child(step.step))
      .when(step.origin === "user", (el) => el.child(this.tag(t, "你加的")))
      .when(canRemove(step), (el) => el.child(div().id(`todo-del-${index}`).flex_none().px(6)
        .text_size(S().small).text_color(t.dim)
        .cursor_pointer().tooltip("删掉这条")
        .hover((st) => st.text_color(t.ansi1))
        .on_mouse_down("left", stop)
        .on_click((_e, cx) => this.drop(cx, index))
        .child("×")));
  }

  // The mark that says the human wrote this step.
  tag(t, label) {
    return div().flex_none().px(6).h(18).flex().items_center().rounded(5)
      .bg(t.raised).text_size(S().tiny).text_color(t.muted).child(label);
  }

  // A line of explanation: why there is nothing to show here.
  note(t, text, color, hint) {
    return v_flex().px(6).py(4).gap(1)
      .child(div().text_size(S().small).text_color(color ?? t.muted).child(text))
      .when(Boolean(hint), (el) => el.child(div().text_size(S().tiny).text_color(t.dim).child(hint)));
  }

  footer(t) {
    const busy = this.busy;
    return h_flex().h(44).flex_none().px(8).gap(6).items_center().border_t(1).border_color(t.border)
      .child(div().flex_1().min_w(0).h(28).px(8).flex().items_center().rounded(7).border_1().border_color(t.border)
        .bg(t.background).cursor_text().on_mouse_down("left", stop)
        .child(Input.new(this.add).flex_1().min_w(0).h_full().text_size(S().small).text_color(t.foreground)))
      .child(div().flex_none().px(10).h(28).flex().items_center().rounded(7).text_size(S().small)
        .text_color(busy ? t.dim : t.foreground).bg(busy ? t.raised : t.selected)
        .when(!busy, (el) => el.cursor_pointer().hover((st) => st.opacity(0.88)))
        .on_mouse_down("left", stop)
        .on_click((_e, cx) => { if (!busy) this.addStep(cx); })
        .child(busy ? "回灌中" : "添加"));
  }
}
