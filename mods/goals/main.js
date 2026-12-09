// The goals panel: goals, the work under them, the acceptance contract, the
// gates that stop them, the decisions that need a person, and the evidence
// behind every verdict.
//
// This is the LoopX core set Musey asked for on 2026-12-09 (docs/LoopX调研.md
// §2): 目标登记表 / 目标状态 / 验收合同 / 验收条款细粒度状态 / 待办状态机 /
// 汇总条 / 证据账本 / 人工闸门 / 决策作用域 / 工作台分层. What we did not take
// is the control plane: no background execution, no multi-agent orchestration,
// no external systems, no telemetry.
import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, TextareaState, Textarea } from "gpui-base";
import { run, theme, settings, focused, checking, openOverlay, closeOverlay, props as blockProps, shared, setShared, watchFolder } from "herdr";
import {
  GOAL_STATUSES, GOAL_STATUS_LABEL, STATUSES, STATUS_LABEL, CHECK_STATUSES, CHECK_STATUS_LABEL,
  GATE_KINDS, GATE_KIND_LABEL, GATE_STATUS_LABEL, DECISION_SCOPES, DECISION_SCOPE_LABEL,
  DECISION_KINDS, DECISION_KIND_LABEL, DECISION_OUTCOMES, DECISION_OUTCOME_LABEL,
  EVIDENCE_KINDS, EVIDENCE_KIND_LABEL, EVIDENCE_TARGET_LABEL,
  FILTERS, VIEWS, newId, summary, filterGoals, insertText, isStuck,
  goalProgress, registry, contractOf, ledgerOf, needsYou, attention,
  todoBlockers, criterionBlockers, goalBlockers,
  upsertGoal, upsertResult, removeGoal, removeResult, setGoalStatus, setTodoStatus,
  upsertCriterion, removeCriterion, setCriterionStatus,
  addGate, decideGate, removeGate, addDecision, settleDecision, removeDecision,
  addLedger, removeLedger, titleProblem, criteriaProblem,
} from "./model.js";
import { readState, writeState, ensureDir, dataDir } from "./store.js";

const MOD = "goals";
const CHANGED = "goals.changed"; // { at }: a dialog changed the file
const NOTICE_MS = 4000;

const stop = (_e, cx) => cx.stop_propagation();
const icon = (name, size, color) => svg(`mods/${MOD}/icons/${name}.svg`).size(size).flex_none().text_color(color);
const message = (e) => String(e?.message ?? e).replace(/^Error:\s*/, "");
const later = (cx, fn) => cx.spawn(async (cx) => { await cx.sleep(0); return fn(cx); });

function S() {
  const b = Number(settings().ui_font_size) || 13;
  return { title: b + 1, body: b, small: b - 1, tiny: b - 2 };
}

function iconButton(id, name, tip, t, onClick, o = {}) {
  return h_flex().id(id).size(o.size ?? 24).flex_none().justify_center().items_center().rounded(6).cursor_pointer()
    .when(Boolean(o.disabled), (el) => el.opacity(0.4))
    .hover((s) => s.bg(t.hover)).on_mouse_down("left", stop)
    .on_click((e, cx) => { if (!o.disabled) onClick(e, cx); })
    .tooltip(tip).child(icon(name, o.icon ?? 13, o.color ?? t.muted));
}

function button(id, label, t, onClick, o = {}) {
  const solid = o.kind === "solid", danger = o.kind === "danger";
  const bg = solid ? t.solid : danger ? t.ansi1 : t.raised;
  const fg = solid ? t.solid_foreground : danger ? t.background : t.foreground;
  return h_flex().id(id).h(26).px(10).gap(5).flex_none().items_center().justify_center().rounded(7)
    .bg(bg).text_color(fg).text_size(S().small).font_semibold()
    .when(!solid && !danger, (el) => el.border_1().border_color(t.border))
    .when(Boolean(o.disabled), (el) => el.opacity(0.45))
    .when(!o.disabled, (el) => el.cursor_pointer().hover((s) => s.opacity(0.88)))
    .on_mouse_down("left", stop)
    .on_click((e, cx) => { if (!o.disabled) onClick(e, cx); })
    .children([o.icon ? icon(o.icon, 12, fg) : null, label].filter(Boolean));
}

// A quiet text action: the module entry points (合同 / 闸门 / 决策 / 证据).
function link(id, text, t, onClick, o = {}) {
  return div().id(id).flex_none().text_size(S().tiny).text_color(o.color ?? t.ansi2).cursor_pointer()
    .when(Boolean(o.disabled), (el) => el.opacity(0.5))
    .hover((s) => s.text_color(t.foreground)).on_mouse_down("left", stop)
    .on_click((e, cx) => { if (!o.disabled) onClick(e, cx); })
    .child(o.suffix ? `${text} ${o.suffix}` : text);
}

function label(text, t) {
  return div().flex_none().text_size(S().tiny).font_semibold().text_color(t.dim).child(text);
}

// A small badge: a status, a gate, a scope.
function chip(text, color, t, o = {}) {
  return div().flex().h(18).px(6).flex_none().items_center().rounded(5)
    .bg(o.bg ?? t.raised).text_color(color).text_size(S().tiny)
    .when(Boolean(o.onClick), (el) => el.cursor_pointer().hover((st) => st.bg(t.hover))
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => o.onClick(cx)))
    .child(text);
}

function inputBox(id, state, t, o = {}) {
  return div().id(id).h(28).px(8).flex().flex_none().items_center().rounded(7).border_1()
    .border_color(o.error ? t.ansi1 : t.border).bg(t.background).cursor_text().on_mouse_down("left", stop)
    .child(Input.new(state).flex_1().min_w(0).h_full().text_size(o.size ?? S().small).text_color(t.foreground));
}

function textBox(id, state, t) {
  return div().id(id).flex_1().min_h(72).px(8).py(6).rounded(7).border_1().border_color(t.border)
    .bg(t.background).cursor_text().on_mouse_down("left", stop)
    .child(Textarea.new(state).size_full().text_size(S().small).text_color(t.foreground));
}

// One segment of the status switch: its label and its own count.
function segment(id, text, count, active, t, onClick) {
  return h_flex().id(id).h(24).px(9).gap(5).flex_none().items_center().rounded(6).cursor_pointer()
    .bg(active ? t.selected : t.background)
    .text_size(S().small).text_color(active ? t.foreground : t.muted)
    .when(active, (el) => el.font_semibold())
    .hover((s) => s.bg(active ? t.selected : t.hover))
    .on_mouse_down("left", stop)
    .on_click((_e, cx) => onClick(cx))
    .child(text)
    .child(div().text_size(S().tiny).text_color(active ? t.muted : t.dim).child(String(count)));
}

// A row of segments that picks one value.
function segRow(items, active, t, prefix, onPick) {
  return h_flex().gap(4).items_center().flex_wrap()
    .children(items.map((it) => segment(`${prefix}-${it.key}`, it.label, 0, active === it.key, t,
      (cx) => onPick(it.key, cx))));
}

// A button inside a clickable row: the click stays with the button.
function rowButton(id, name, tip, t, onClick, o = {}) {
  return iconButton(id, name, tip, t, (e, cx) => { cx.stop_propagation(); onClick(e, cx); }, o);
}

const openDialog = (props, width, height) => openOverlay({ mod: MOD, kind: "dialog", width, height, props });

const todoColor = (t, status) => (status === "doing" ? t.working
  : status === "done" ? t.done
    : status === "blocked" ? t.ansi1
      : status === "deferred" ? t.dim : t.border);

const checkColor = (t, status) => (status === "accepted" ? t.done
  : status === "failed" ? t.ansi1
    : status === "held" ? t.ansi2
      : status === "stale" ? t.ansi2 : t.muted);

// A path with a line number is a line, an image is a shot, anything else a file.
function guessKind(ref) {
  if (/\.(png|jpe?g|gif|webp)$/i.test(ref)) return "shot";
  if (/:\d+$/.test(ref)) return "line";
  if (ref.includes("/") || ref.includes(".")) return "file";
  return "text";
}

export default class Goals extends View {
  init(_props, cx) {
    this.role = blockProps()?.role ?? "panel";
    if (this.role !== "panel") return this.initDialog(cx);
    this.state = null;      // the goals on disk
    this.error = null;      // why they could not be read
    this.notice = null;     // { text, kind, at }
    this.view = "overview"; // the workbench layer
    this.filter = "all";    // the status the list shows
    this.collapsed = new Set();
    this.query = InputState.new({ placeholder: "搜目标、工作项、验收标准、证据" });
    this.query.on("change", (_e, cx) => cx.notify());
    this.seen = shared(CHANGED)?.at ?? 0;
    if (checking()) return;
    cx.spawn(async (cx) => this.reload(cx));
    cx.spawn(async (cx) => this.watch(cx));
  }

  async reload(cx) {
    try {
      this.state = await readState();
      this.error = null;
    } catch (e) {
      this.error = message(e);
    }
    cx.notify();
  }

  // The goals file can change outside the panel: another copy of it, or a text
  // editor. The folder watch says so, and the panel shows what is on disk.
  // This is the official way (watchFolder); a timer would be reported as a
  // stranded task on every hot reload.
  async watch(cx) {
    for (;;) {
      await ensureDir();
      const w = watchFolder(dataDir());
      try { await w; } catch { await cx.sleep(5000); }
      w.cancel();
      await cx.sleep(200);
      await this.reload(cx);
    }
  }

  // Writes the file and tells the other copies of the panel about it.
  async save(cx, state) {
    await writeState(state);
    setShared(CHANGED, { at: Date.now() });
    await this.reload(cx);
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

  toggleGoal(id) {
    if (this.collapsed.has(id)) this.collapsed.delete(id);
    else this.collapsed.add(id);
  }

  // 待办状态机：待办 → 进行中 → 受阻 → 搁置 → 已完成 → 待办.
  async cycleTodo(cx, goal, result) {
    const at = STATUSES.indexOf(result.status);
    const next = STATUSES[(at + 1) % STATUSES.length];
    if (next === "done") {
      const blockers = todoBlockers(result, goal);
      if (blockers.length) { this.say(cx, blockers[0], "error"); return cx.notify(); }
    }
    await this.save(cx, setTodoStatus(this.state, goal.id, result.id, next));
  }

  // 验收条款状态：待验 → 部分通过 → 未通过 → 等你确认 → 依据过期 → 已验收.
  async cycleCheck(cx, goal, criterion) {
    const at = CHECK_STATUSES.indexOf(criterion.status);
    const next = CHECK_STATUSES[(at + 1) % CHECK_STATUSES.length];
    if (next === "accepted") {
      const blockers = criterionBlockers(criterion, goal);
      if (blockers.length) { this.say(cx, blockers[0], "error"); return cx.notify(); }
    }
    await this.save(cx, setCriterionStatus(this.state, goal.id, criterion.id, next));
  }

  // 目标状态：进行中 → 暂停 → 已完成 → 已放弃 → 进行中.
  async cycleGoal(cx, goal) {
    const at = GOAL_STATUSES.indexOf(goal.status);
    const next = GOAL_STATUSES[(at + 1) % GOAL_STATUSES.length];
    if (next === "done") {
      const blockers = goalBlockers(goal);
      if (blockers.length) { this.say(cx, blockers[0], "error"); return cx.notify(); }
    }
    await this.save(cx, setGoalStatus(this.state, goal.id, next));
  }

  // Puts a result into the focused terminal: the same way the prompt templates do it.
  insert(cx, goal, result) {
    const term = focused()?.terminal;
    if (!term) { this.say(cx, "先点一下终端，再插入结果", "error"); return cx.notify(); }
    run("pane.focus", { terminal: term });
    cx.write_to_clipboard(insertText(goal, result));
    run("terminal.paste");
    this.say(cx, `已把「${result.title}」插入终端`);
    cx.notify();
  }

  openGoalDialog(cx, goal) {
    openDialog({ role: "goal", goal: goal ?? null }, 460, 400);
  }

  openResultDialog(cx, goal, result) {
    openDialog({ role: "result", goal, result: result ?? null }, 460, 460);
  }

  openContractDialog(cx, goal) {
    openDialog({ role: "contract", goal }, 520, 520);
  }

  openCriterionDialog(cx, goal, criterion, resultId) {
    openDialog({ role: "criterion", goal, criterion: criterion ?? null, resultId: resultId ?? "" }, 500, 540);
  }

  openGateDialog(cx, goal) {
    openDialog({ role: "gate", goal }, 480, 540);
  }

  openDecisionDialog(cx, goal) {
    openDialog({ role: "decision", goal }, 500, 560);
  }

  openLedgerDialog(cx, goal, targetType, targetId) {
    openDialog({ role: "ledger", goal, targetType: targetType ?? "goal", targetId: targetId ?? "" }, 480, 540);
  }

  render(cx) {
    if (this.role !== "panel") return this.renderDialog(cx);
    const t = theme();
    const change = shared(CHANGED);
    if (change?.at && change.at !== this.seen) {
      this.seen = change.at;
      later(cx, (cx) => this.reload(cx));
    }
    return v_flex().id(MOD).size_full().min_h(0).rounded(10).overflow_hidden()
      .bg(t.background).border_1().border_color(t.border).text_color(t.foreground).text_size(S().body)
      .child(this.header(t))
      .child(this.toolbar(t))
      .child(this.body(t))
      .child(this.footer(t));
  }

  header(t) {
    const s = summary(this.state);
    const a = attention(this.state);
    return h_flex().h(40).flex_none().px(12).gap(8).items_center().border_b(1).border_color(t.border)
      .child(image(`mods/${MOD}/mark.svg`).w(16).h(16).flex_none())
      .child(div().flex_none().text_size(S().title).font_semibold().child("目标"))
      .child(div().flex_1().min_w(0).truncate().text_size(S().tiny).text_color(t.dim)
        .child(`目标 ${s.goals} · 工作项 ${s.results} · 完成 ${s.done} · 卡住 ${s.stuck}`))
      .when(a.total > 0, (el) => el.child(chip(`等你 ${a.total}`, t.ansi2, t)))
      .child(iconButton("reload", "reload", "重新加载", t, (_e, cx) => cx.spawn(async (cx) => this.reload(cx))));
  }

  toolbar(t) {
    const counts = { all: 0, todo: 0, doing: 0, done: 0 };
    for (const g of this.state?.goals ?? []) {
      for (const r of g.results) {
        counts.all += 1;
        counts[r.status] += 1;
      }
    }
    const a = attention(this.state);
    const viewCounts = {
      overview: this.state?.goals.length ?? 0,
      registry: this.state?.goals.length ?? 0,
      needs: a.total,
      now: counts.doing,
      results: counts.done,
    };
    return v_flex().flex_none().px(12).pt(8).pb(6).gap(6)
      .child(div().h(28).flex().items_center().rounded(7).border_1().border_color(t.border).bg(t.background)
        .cursor_text().on_mouse_down("left", stop)
        .child(Input.new(this.query).flex_1().min_w(0).h_full().px(8).text_size(S().small).text_color(t.foreground)))
      .child(h_flex().gap(4).items_center()
        .children(VIEWS.map((v) => segment(`view-${v.key}`, v.label, viewCounts[v.key] ?? 0,
          this.view === v.key, t, (cx) => { this.view = v.key; cx.notify(); }))))
      .when(this.view === "overview", (el) => el.child(h_flex().gap(4).items_center()
        .children(FILTERS.map((f) => segment(`seg-${f.key}`, f.label, counts[f.key] ?? 0, this.filter === f.key, t,
          (cx) => { this.filter = f.key; cx.notify(); })))));
  }

  body(t) {
    if (this.error) return this.empty(t, this.error);
    if (!this.state) return this.empty(t, "加载中…");
    if (this.view === "registry") return this.registryView(t);
    if (this.view === "needs") return this.needsView(t);
    if (this.view === "now") return this.nowView(t);
    if (this.view === "results") return this.resultsView(t);
    return this.overviewView(t);
  }

  // 总览：方向与现在的进展。
  overviewView(t) {
    const shown = filterGoals(this.state, { query: this.query.value(), status: this.filter });
    if (!shown.length) {
      return this.empty(t, this.state.goals.length
        ? "没有匹配的目标或工作项"
        : "还没有目标。目标下面挂可验证的工作项，每条都要有验收标准和证据。");
    }
    return v_flex().flex_1().min_h(0).overflow_y_scrollbar().px(6).py(4).gap(2)
      .children(shown.map(({ goal, results }) => this.goalBlock(t, goal, results)));
  }

  // 登记表：一张表看清所有目标。
  registryView(t) {
    const rows = registry(this.state);
    if (!rows.length) return this.empty(t, "还没有目标。");
    return v_flex().flex_1().min_h(0).overflow_y_scrollbar().px(6).py(4).gap(2)
      .child(h_flex().px(8).gap(6).items_center().text_size(S().tiny).text_color(t.dim)
        .child(div().flex_1().min_w(0).child("目标"))
        .child(div().flex_none().w(52).child("状态"))
        .child(div().flex_none().w(30).child("完成"))
        .child(div().flex_none().w(38).child("等你"))
        .child(div().flex_none().w(64).child("截止")))
      .children(rows.map((row) => v_flex().id(`reg-${row.goal.id}`).px(8).py(6).gap(4).rounded(8)
        .cursor_pointer().hover((st) => st.bg(t.hover)).on_mouse_down("left", stop)
        .on_click((_e, cx) => { this.view = "overview"; this.collapsed.delete(row.goal.id); cx.notify(); })
        .child(h_flex().gap(6).items_center().min_w(0)
          .child(div().flex_1().min_w(0).truncate().text_size(S().small).child(row.goal.title)))
        .child(h_flex().gap(6).items_center()
          .child(div().flex_none().w(52).text_size(S().tiny).text_color(t.muted).child(GOAL_STATUS_LABEL[row.goal.status]))
          .child(div().flex_none().w(30).text_size(S().tiny).text_color(t.dim).child(`${row.done}/${row.todos}`))
          .child(div().flex_none().w(38).text_size(S().tiny).text_color(row.pending ? t.ansi2 : t.dim)
            .child(row.pending ? `等你 ${row.pending}` : "—"))
          .child(div().flex_none().w(64).text_size(S().tiny).text_color(t.dim).child(row.goal.due || "—")))));
  }

  // 需要你：闸门、待拍板的决策、没过的条款、受阻的工作项。
  needsView(t) {
    const n = needsYou(this.state);
    if (!n.gates.length && !n.decisions.length && !n.criteria.length && !n.blocked.length) {
      return this.empty(t, "没有等你处理的事。");
    }
    const gateRows = n.gates.map(({ goal, gate }) => {
      const head = h_flex().gap(6).items_center().min_w(0)
        .child(chip("等你", t.ansi2, t))
        .child(div().flex_1().min_w(0).truncate().text_size(S().small).child(gate.title))
        .child(button(`gate-ok-${gate.id}`, "放行", t, (_e, cx) => cx.spawn(async (cx) =>
          this.save(cx, decideGate(this.state, goal.id, gate.id, "approved")))))
        .child(button(`gate-no-${gate.id}`, "否决", t, (_e, cx) => cx.spawn(async (cx) =>
          this.save(cx, decideGate(this.state, goal.id, gate.id, "rejected")))));
      const sub = div().text_size(S().tiny).text_color(t.dim)
        .child(`${GATE_KIND_LABEL[gate.kind]} · ${goal.title}${gate.note ? ` · ${gate.note}` : ""}`);
      return v_flex().px(8).py(6).gap(4).rounded(8).bg(t.raised).child(head).child(sub);
    });
    const decisionRows = n.decisions.map(({ goal, decision }) => {
      const head = h_flex().gap(6).items_center().min_w(0)
        .child(chip(DECISION_SCOPE_LABEL[decision.scope], t.ansi2, t))
        .child(div().flex_1().min_w(0).truncate().text_size(S().small).child(decision.title))
        .child(button(`dec-ok-${decision.id}`, "批准", t, (_e, cx) => cx.spawn(async (cx) =>
          this.save(cx, settleDecision(this.state, goal.id, decision.id, "approve")))))
        .child(button(`dec-no-${decision.id}`, "否决", t, (_e, cx) => cx.spawn(async (cx) =>
          this.save(cx, settleDecision(this.state, goal.id, decision.id, "reject")))));
      const sub = div().text_size(S().tiny).text_color(t.dim)
        .child(`${DECISION_KIND_LABEL[decision.kind]} · ${goal.title}${decision.note ? ` · ${decision.note}` : ""}`);
      return v_flex().px(8).py(6).gap(4).rounded(8).bg(t.raised).child(head).child(sub);
    });
    const criterionRows = n.criteria.map(({ goal, criterion }) => {
      const head = h_flex().gap(6).items_center().min_w(0)
        .child(chip(CHECK_STATUS_LABEL[criterion.status], checkColor(t, criterion.status), t))
        .child(div().flex_1().min_w(0).truncate().text_size(S().small).cursor_pointer()
          .on_mouse_down("left", stop)
          .on_click((_e, cx) => this.openCriterionDialog(cx, goal, criterion, criterion.resultId))
          .child(criterion.description))
        .child(link(`crit-fix-${criterion.id}`, "去处理", t, (_e, cx) =>
          this.openCriterionDialog(cx, goal, criterion, criterion.resultId)));
      return v_flex().px(8).py(6).gap(4).rounded(8).bg(t.raised).child(head)
        .child(div().text_size(S().tiny).text_color(t.dim).child(goal.title));
    });
    const blockedRows = n.blocked.map(({ goal, result }) => {
      const head = h_flex().gap(6).items_center().min_w(0)
        .child(chip("受阻", t.ansi1, t))
        .child(div().flex_1().min_w(0).truncate().text_size(S().small).cursor_pointer()
          .on_mouse_down("left", stop)
          .on_click((_e, cx) => this.openResultDialog(cx, goal, result))
          .child(result.title))
        .child(link(`res-fix-${result.id}`, "去处理", t, (_e, cx) => this.openResultDialog(cx, goal, result)));
      return v_flex().px(8).py(6).gap(4).rounded(8).bg(t.raised).child(head)
        .child(div().text_size(S().tiny).text_color(t.dim).child(goal.title));
    });
    return v_flex().flex_1().min_h(0).overflow_y_scrollbar().px(6).py(4).gap(8)
      .children([
        this.section(t, "闸门等你确认", gateRows),
        this.section(t, "决策等你拍板", decisionRows),
        this.section(t, "验收条款没过", criterionRows),
        this.section(t, "受阻的工作项", blockedRows),
      ].filter(Boolean));
  }

  // 现在：正在做的事和被搁置的事。
  nowView(t) {
    const rows = [];
    for (const goal of this.state.goals) {
      for (const result of goal.results) {
        if (result.status === "doing" || result.status === "deferred") rows.push({ goal, result });
      }
    }
    if (!rows.length) return this.empty(t, "现在没有进行中的工作项。");
    return v_flex().flex_1().min_h(0).overflow_y_scrollbar().px(6).py(4).gap(2)
      .children(rows.map(({ goal, result }) => this.resultRow(t, goal, result)));
  }

  // 结果：做完的事、验收过的条款、证据账本。
  resultsView(t) {
    const done = [];
    const accepted = [];
    const ledger = [];
    for (const goal of this.state.goals) {
      for (const result of goal.results) {
        if (result.status === "done") done.push({ goal, result });
      }
      for (const criterion of goal.criteria) {
        if (criterion.status === "accepted") accepted.push({ goal, criterion });
      }
      for (const entry of ledgerOf(goal)) ledger.push({ goal, entry });
    }
    if (!done.length && !accepted.length && !ledger.length) return this.empty(t, "还没有结果。");
    const doneRows = done.map(({ goal, result }) => {
      const head = h_flex().gap(6).items_center().min_w(0)
        .child(chip("已完成", t.done, t))
        .child(div().flex_1().min_w(0).truncate().text_size(S().small).child(result.title));
      return v_flex().px(8).py(6).gap(3).rounded(8).bg(t.raised).child(head)
        .child(div().text_size(S().tiny).text_color(t.dim)
          .child(`${goal.title} · ${result.evidence || result.verifiedBy || "（人工验收）"}`));
    });
    const acceptedRows = accepted.map(({ goal, criterion }) => {
      const head = h_flex().gap(6).items_center().min_w(0)
        .child(chip("已验收", t.done, t))
        .child(div().flex_1().min_w(0).truncate().text_size(S().small).child(criterion.description));
      return v_flex().px(8).py(6).gap(3).rounded(8).bg(t.raised).child(head)
        .child(div().text_size(S().tiny).text_color(t.dim).child(goal.title));
    });
    const ledgerRows = ledger.map(({ goal, entry }) => {
      const head = h_flex().gap(6).items_center().min_w(0)
        .child(chip(EVIDENCE_KIND_LABEL[entry.kind], t.ansi2, t))
        .child(div().flex_1().min_w(0).truncate().text_size(S().small).child(entry.ref));
      return v_flex().px(8).py(6).gap(3).rounded(8).bg(t.raised).child(head)
        .child(div().text_size(S().tiny).text_color(t.dim)
          .child(`${goal.title} · ${EVIDENCE_TARGET_LABEL[entry.targetType]}${entry.note ? ` · ${entry.note}` : ""}`));
    });
    return v_flex().flex_1().min_h(0).overflow_y_scrollbar().px(6).py(4).gap(8)
      .children([
        this.section(t, "已完成的工作项", doneRows),
        this.section(t, "已验收的条款", acceptedRows),
        this.section(t, "证据账本", ledgerRows),
      ].filter(Boolean));
  }

  section(t, title, rows) {
    if (!rows.length) return null;
    return v_flex().flex_none().gap(2)
      .child(div().px(8).text_size(S().tiny).font_semibold().text_color(t.dim).child(title))
      .children(rows);
  }

  goalBlock(t, goal, results) {
    const open = !this.collapsed.has(goal.id);
    const p = goalProgress(goal);
    const loose = (goal.criteria ?? []).filter((c) => !c.resultId);
    return v_flex().flex_none().gap(1)
      .child(h_flex().id(`goal-${goal.id}`).px(8).py(6).gap(6).items_center().rounded(8).cursor_pointer()
        .hover((st) => st.bg(t.hover)).on_mouse_down("left", stop)
        .on_click((_e, cx) => { this.toggleGoal(goal.id); cx.notify(); })
        .child(div().flex_none().text_size(S().small).text_color(t.dim).child(open ? "▾" : "▸"))
        .child(chip(GOAL_STATUS_LABEL[goal.status], goal.status === "done" ? t.done : goal.status === "paused" ? t.ansi2 : t.muted, t, {
          onClick: (cx) => {
            cx.stop_propagation();
            cx.spawn(async (cx) => this.cycleGoal(cx, goal));
          },
        }))
        .child(div().flex_1().min_w(0).truncate().font_semibold().text_size(S().small).child(goal.title))
        .when(p.pending > 0, (el) => el.child(chip(`等你 ${p.pending}`, t.ansi2, t)))
        .child(div().flex_none().text_size(S().tiny).text_color(t.dim).child(`${p.done}/${p.todos}`))
        .child(rowButton(`goal-add-${goal.id}`, "plus", "加一条工作项", t, (_e, cx) => this.openResultDialog(cx, goal, null)))
        .child(rowButton(`goal-edit-${goal.id}`, "edit", "编辑目标", t, (_e, cx) => this.openGoalDialog(cx, goal))))
      .when(open, (el) => el.children([
        this.goalActions(t, goal),
        ...results.map((r) => this.resultRow(t, goal, r)),
        ...loose.map((c) => this.criterionRow(t, goal, c)),
      ]));
  }

  // The module entry points of one goal.
  goalActions(t, goal) {
    const p = goalProgress(goal);
    return h_flex().px(10).py(2).gap(10).items_center()
      .child(link(`g-contract-${goal.id}`, "合同", t, (_e, cx) => this.openContractDialog(cx, goal),
        { suffix: p.criteria ? `${p.accepted}/${p.criteria}` : "" }))
      .child(link(`g-gates-${goal.id}`, "闸门", t, (_e, cx) => this.openGateDialog(cx, goal),
        { suffix: p.pending ? `${p.pending}` : "" }))
      .child(link(`g-dec-${goal.id}`, "决策", t, (_e, cx) => this.openDecisionDialog(cx, goal),
        { suffix: p.decisions ? `${p.decisions}` : "" }))
      .child(link(`g-ledger-${goal.id}`, "证据", t, (_e, cx) => this.openLedgerDialog(cx, goal, "goal", goal.id),
        { suffix: `${(goal.ledger ?? []).length}` }));
  }

  resultRow(t, goal, r) {
    const stuck = isStuck(r);
    const gate = (goal.gates ?? []).find((g) => g.status === "pending" && g.resultId === r.id);
    const bound = (goal.criteria ?? []).filter((c) => c.resultId === r.id);
    return v_flex().id(`res-${r.id}`).mx(6).px(8).py(6).gap(3).rounded(8)
      .hover((st) => st.bg(t.hover))
      .child(h_flex().gap(6).items_center().min_w(0)
        .child(div().id(`dot-${r.id}`).size(12).flex_none().rounded_full().border_1()
          .border_color(stuck ? t.ansi1 : todoColor(t, r.status))
          .when(r.status !== "todo", (el) => el.bg(stuck ? t.ansi1 : todoColor(t, r.status)))
          .cursor_pointer().tooltip("点一下换状态")
          .on_mouse_down("left", stop)
          .on_click((_e, cx) => cx.spawn(async (cx) => this.cycleTodo(cx, goal, r))))
        .child(div().flex_1().min_w(0).truncate().text_size(S().small)
          .text_color(r.status === "done" ? t.dim : t.foreground)
          .cursor_pointer()
          .on_mouse_down("left", stop)
          .on_click((_e, cx) => { this.openResultDialog(cx, goal, r); cx.notify(); })
          .child(r.title))
        .when(r.status !== "todo", (el) => el.child(chip(STATUS_LABEL[r.status],
          r.status === "todo" ? t.muted : todoColor(t, r.status), t)))
        .when(stuck, (el) => el.child(chip("卡住", t.ansi1, t)))
        .when(Boolean(gate), (el) => el.child(chip("等你", t.ansi2, t)))
        .child(rowButton(`ins-${r.id}`, "insert", "插入终端", t, (_e, cx) => this.insert(cx, goal, r),
          { color: t.ansi2, icon: 12 })))
      .child(div().text_size(S().tiny).text_color(t.dim).child(`验收：${r.criteria}`))
      .when(Boolean(r.evidence), (el) => el.child(div().text_size(S().tiny).text_color(t.muted).child(`证据：${r.evidence}`)))
      .when(bound.length > 0, (el) => el.child(h_flex().gap(6).items_center().flex_wrap()
        .children(bound.map((c) => this.criterionChip(t, goal, c)))));
  }

  // A criterion: its fine-grained state, clickable.
  criterionChip(t, goal, c) {
    return chip(CHECK_STATUS_LABEL[c.status], checkColor(t, c.status), t, {
      onClick: (cx) => {
        cx.stop_propagation();
        cx.spawn(async (cx) => this.cycleCheck(cx, goal, c));
      },
    });
  }

  criterionRow(t, goal, c) {
    return v_flex().id(`crit-${c.id}`).mx(6).px(8).py(5).gap(3).rounded(8)
      .hover((st) => st.bg(t.hover))
      .child(h_flex().gap(6).items_center().min_w(0)
        .child(this.criterionChip(t, goal, c))
        .child(div().flex_1().min_w(0).truncate().text_size(S().small).cursor_pointer()
          .on_mouse_down("left", stop)
          .on_click((_e, cx) => this.openCriterionDialog(cx, goal, c, c.resultId))
          .child(c.description))
        .child(link(`crit-ev-${c.id}`, "证据", t, (_e, cx) => this.openLedgerDialog(cx, goal, "criterion", c.id))))
      .child(div().text_size(S().tiny).text_color(t.dim).child("验收条款"));
  }

  empty(t, text) {
    return v_flex().flex_1().min_h(0).px(12).py(16).gap(4)
      .child(div().text_size(S().small).text_color(t.muted).child(text))
      .child(div().text_size(S().tiny).text_color(t.dim)
        .child("目标是「要什么」，工作项是「做出什么」，证据是「凭什么算做完」"));
  }

  footer(t) {
    return h_flex().h(40).flex_none().px(10).gap(8).items_center().border_t(1).border_color(t.border)
      .child(this.notice
        ? div().flex_1().min_w(0).truncate().text_size(S().tiny).text_color(this.notice.kind === "error" ? t.ansi1 : t.muted)
          .child(this.notice.text)
        : div().flex_1().min_w(0).truncate().text_size(S().tiny).text_color(t.dim)
          .child("目标 → 工作项 → 验收条款 → 证据；没证据不算完成"))
      .child(button("new-goal", "新建目标", t, (_e, cx) => this.openGoalDialog(cx, null), { icon: "plus" }));
  }

  // ---- Dialogs ----

  initDialog(cx) {
    const p = blockProps();
    this.p = p;
    this.busy = false;
    this.err = null;
    this.note = null;
    this.goal = p.goal ?? null;
    if (p.role === "goal") {
      const g = p.goal ?? {};
      this.titleIn = InputState.new({ value: g.title ?? "", placeholder: "标题，例如 把面板做出来" });
      this.intentIn = TextareaState.new({ value: g.intent ?? "", placeholder: "一句目标描述（可后填）", rows: 3 });
      this.nonGoalsIn = TextareaState.new({ value: g.nonGoals ?? "", placeholder: "这次不做什么（可后填）", rows: 2 });
      this.dueIn = InputState.new({ value: g.due ?? "", placeholder: "截止日期 YYYY-MM-DD（可选）" });
      this.status = GOAL_STATUSES.includes(g.status) ? g.status : "active";
    }
    if (p.role === "result") {
      const r = p.result ?? {};
      this.titleIn = InputState.new({ value: r.title ?? "", placeholder: "工作项标题，例如 调研文档写完" });
      this.criteriaIn = TextareaState.new({ value: r.criteria ?? "", placeholder: "验收标准：凭什么算做完", rows: 3 });
      this.evidenceIn = InputState.new({ value: r.evidence ?? "", placeholder: "证据：文件路径、链接或一句话（可后填）" });
      this.status = STATUSES.includes(r.status) ? r.status : "todo";
      this.verified = Boolean(r.verifiedBy);
    }
    if (p.role === "contract") {
      this.newDesc = InputState.new({ placeholder: "新条款：这条凭什么算过" });
    }
    if (p.role === "criterion") {
      const c = p.criterion ?? {};
      this.descIn = InputState.new({ value: c.description ?? "", placeholder: "验收条款：这条凭什么算过" });
      this.noteIn = InputState.new({ value: c.note ?? "", placeholder: "备注（可后填）" });
      this.status = CHECK_STATUSES.includes(c.status) ? c.status : "unverified";
      this.bindId = c.resultId ?? p.resultId ?? "";
      this.verified = Boolean(c.verifiedBy);
      this.refIn = InputState.new({ placeholder: "证据：文件路径、路径:行号 或截图路径" });
    }
    if (p.role === "gate") {
      this.titleIn = InputState.new({ placeholder: "闸门：到这一步要你点头" });
      this.noteIn = InputState.new({ placeholder: "备注（可后填）" });
      this.kind = "owner";
      this.bindId = "";
    }
    if (p.role === "decision") {
      this.titleIn = InputState.new({ placeholder: "要拍板的事" });
      this.noteIn = InputState.new({ placeholder: "备注（可后填）" });
      this.scope = "action";
      this.kind = "write";
      this.outcome = "";
    }
    if (p.role === "ledger") {
      this.refIn = InputState.new({ placeholder: "文件路径、路径:行号 或截图路径" });
      this.noteIn = InputState.new({ placeholder: "这条证据说明什么（可后填）" });
      this.evKind = "file";
      this.targetType = p.targetType ?? "goal";
      this.targetId = p.targetId ?? "";
    }
    // The goal behind the dialog, fresh from disk: the panel may have moved on.
    cx.spawn(async (cx) => {
      const state = await readState().catch(() => null);
      const found = state?.goals.find((g) => g.id === p.goal?.id);
      if (found) { this.goal = found; cx.notify(); }
    });
  }

  close() { closeOverlay(blockProps().overlay); }

  // The state on disk, with the goal the dialog is about.
  async load() {
    const state = await readState();
    const goal = state.goals.find((g) => g.id === this.p.goal?.id) ?? null;
    return { state, goal };
  }

  async refreshGoal(cx) {
    const state = await readState().catch(() => null);
    const found = state?.goals.find((g) => g.id === this.p.goal?.id);
    if (found) this.goal = found;
    cx.notify();
  }

  async doSaveGoal(cx) {
    const problem = titleProblem(this.titleIn.value());
    if (problem) { this.err = problem; return cx.notify(); }
    this.busy = true; cx.notify();
    try {
      const { state, goal } = await this.load();
      const next = {
        ...(goal ?? { id: newId("g"), createdAt: Date.now(), results: [], criteria: [], gates: [], decisions: [], ledger: [] }),
        id: goal?.id ?? newId("g"),
        title: this.titleIn.value().trim(),
        intent: this.intentIn.value().trim(),
        nonGoals: this.nonGoalsIn.value().trim(),
        due: this.dueIn.value().trim(),
        status: this.status,
      };
      await writeState(upsertGoal(state, next));
      setShared(CHANGED, { at: Date.now() });
      this.close();
    } catch (e) {
      this.err = message(e);
      this.busy = false;
      cx.notify();
    }
  }

  async doDeleteGoal(cx) {
    this.busy = true; cx.notify();
    try {
      const { state } = await this.load();
      await writeState(removeGoal(state, this.p.goal.id));
      setShared(CHANGED, { at: Date.now() });
      this.close();
    } catch (e) {
      this.err = message(e);
      this.busy = false;
      cx.notify();
    }
  }

  async doSaveResult(cx) {
    const problem = titleProblem(this.titleIn.value()) ?? criteriaProblem(this.criteriaIn.value());
    if (problem) { this.err = problem; return cx.notify(); }
    const evidence = this.evidenceIn.value().trim();
    const verifiedBy = this.verified
      ? (this.p.result?.verifiedBy || new Date().toISOString().slice(0, 10))
      : (this.p.result?.verifiedBy ?? "");
    this.busy = true; cx.notify();
    try {
      const { state, goal } = await this.load();
      if (!goal) throw new Error("这个目标已经不在了");
      const result = {
        ...(this.p.result ?? {}),
        id: this.p.result?.id ?? newId("r"),
        title: this.titleIn.value().trim(),
        criteria: this.criteriaIn.value().trim(),
        evidence,
        verifiedBy,
        status: this.status,
        createdAt: this.p.result?.createdAt ?? Date.now(),
      };
      if (this.status === "done") {
        const blockers = todoBlockers(result, goal);
        if (blockers.length) { this.err = blockers[0]; this.busy = false; return cx.notify(); }
      }
      await writeState(upsertResult(state, goal.id, result));
      setShared(CHANGED, { at: Date.now() });
      this.close();
    } catch (e) {
      this.err = message(e);
      this.busy = false;
      cx.notify();
    }
  }

  async doDeleteResult(cx) {
    this.busy = true; cx.notify();
    try {
      const { state, goal } = await this.load();
      await writeState(removeResult(state, goal.id, this.p.result.id));
      setShared(CHANGED, { at: Date.now() });
      this.close();
    } catch (e) {
      this.err = message(e);
      this.busy = false;
      cx.notify();
    }
  }

  async doSaveCriterion(cx) {
    const problem = titleProblem(this.descIn.value());
    if (problem) { this.err = problem; return cx.notify(); }
    this.busy = true; cx.notify();
    try {
      const { state, goal } = await this.load();
      if (!goal) throw new Error("这个目标已经不在了");
      const criterion = {
        ...(this.p.criterion ?? {}),
        id: this.p.criterion?.id ?? newId("c"),
        description: this.descIn.value().trim(),
        note: this.noteIn.value().trim(),
        resultId: this.bindId,
        status: this.status,
        verifiedBy: this.verified
          ? (this.p.criterion?.verifiedBy || new Date().toISOString().slice(0, 10))
          : (this.p.criterion?.verifiedBy ?? ""),
        updatedAt: Date.now(),
      };
      if (this.status === "accepted") {
        const blockers = criterionBlockers(criterion, goal);
        if (blockers.length) { this.err = blockers[0]; this.busy = false; return cx.notify(); }
      }
      await writeState(upsertCriterion(state, goal.id, criterion));
      setShared(CHANGED, { at: Date.now() });
      this.close();
    } catch (e) {
      this.err = message(e);
      this.busy = false;
      cx.notify();
    }
  }

  async doDeleteCriterion(cx) {
    this.busy = true; cx.notify();
    try {
      const { state, goal } = await this.load();
      await writeState(removeCriterion(state, goal.id, this.p.criterion.id));
      setShared(CHANGED, { at: Date.now() });
      this.close();
    } catch (e) {
      this.err = message(e);
      this.busy = false;
      cx.notify();
    }
  }

  async doAddGate(cx) {
    const problem = titleProblem(this.titleIn.value());
    if (problem) { this.err = problem; return cx.notify(); }
    this.busy = true; cx.notify();
    try {
      const { state, goal } = await this.load();
      if (!goal) throw new Error("这个目标已经不在了");
      await writeState(addGate(state, goal.id, {
        kind: this.kind,
        title: this.titleIn.value().trim(),
        note: this.noteIn.value().trim(),
        resultId: this.bindId,
        criterionId: "",
      }));
      setShared(CHANGED, { at: Date.now() });
      this.titleIn = InputState.new({ placeholder: "闸门：到这一步要你点头" });
      this.noteIn = InputState.new({ placeholder: "备注（可后填）" });
      this.note = "闸门加上了";
      this.busy = false;
      await this.refreshGoal(cx);
    } catch (e) {
      this.err = message(e);
      this.busy = false;
      cx.notify();
    }
  }

  async doAddDecision(cx) {
    const problem = titleProblem(this.titleIn.value());
    if (problem) { this.err = problem; return cx.notify(); }
    this.busy = true; cx.notify();
    try {
      const { state, goal } = await this.load();
      if (!goal) throw new Error("这个目标已经不在了");
      await writeState(addDecision(state, goal.id, {
        scope: this.scope,
        kind: this.kind,
        outcome: this.outcome,
        title: this.titleIn.value().trim(),
        note: this.noteIn.value().trim(),
      }));
      setShared(CHANGED, { at: Date.now() });
      this.titleIn = InputState.new({ placeholder: "要拍板的事" });
      this.noteIn = InputState.new({ placeholder: "备注（可后填）" });
      this.note = "决策记下了";
      this.busy = false;
      await this.refreshGoal(cx);
    } catch (e) {
      this.err = message(e);
      this.busy = false;
      cx.notify();
    }
  }

  async doAddLedger(cx) {
    const ref = this.refIn.value().trim();
    if (!ref) { this.err = "写上证据：文件路径、路径:行号 或截图路径"; return cx.notify(); }
    this.busy = true; cx.notify();
    try {
      const { state, goal } = await this.load();
      if (!goal) throw new Error("这个目标已经不在了");
      await writeState(addLedger(state, goal.id, {
        kind: this.evKind,
        ref,
        note: this.noteIn.value().trim(),
        targetType: this.targetType,
        targetId: this.targetId,
      }));
      setShared(CHANGED, { at: Date.now() });
      this.refIn = InputState.new({ placeholder: "文件路径、路径:行号 或截图路径" });
      this.noteIn = InputState.new({ placeholder: "这条证据说明什么（可后填）" });
      this.note = "证据挂上了";
      this.busy = false;
      await this.refreshGoal(cx);
    } catch (e) {
      this.err = message(e);
      this.busy = false;
      cx.notify();
    }
  }

  // Puts the result the form holds into the focused terminal.
  insertFromForm(cx) {
    const term = focused()?.terminal;
    if (!term) { this.err = "先点一下终端，再插入结果"; return cx.notify(); }
    const result = {
      title: this.titleIn.value().trim(),
      criteria: this.criteriaIn.value().trim(),
      evidence: this.evidenceIn.value().trim(),
      verifiedBy: this.verified ? "1" : "",
    };
    run("pane.focus", { terminal: term });
    cx.write_to_clipboard(insertText(this.goal, result));
    run("terminal.paste");
    this.note = "已插入终端";
    cx.notify();
  }

  dialog(t, title, sub, body, buttons) {
    return v_flex().size_full().min_h(0).text_size(S().body).text_color(t.foreground)
      .child(v_flex().px(18).pt(16).pb(10).gap(3).flex_none()
        .child(div().text_size(S().title + 1).font_semibold().child(title))
        .children([sub ? div().text_size(S().small).text_color(t.muted).child(sub) : null].filter(Boolean)))
      .child(v_flex().flex_1().min_h(0).px(18).gap(8).overflow_y_scrollbar().children(body.filter(Boolean)))
      .child(h_flex().h(50).flex_none().px(18).gap(8).items_center()
        .child(this.err ? div().flex_1().min_w(0).text_size(S().small).text_color(t.ansi1).child(this.err)
          : this.note ? div().flex_1().min_w(0).text_size(S().small).text_color(t.muted).child(this.note)
            : div().flex_1())
        .children(buttons));
  }

  // The work items of the goal, as a pick list.
  bindSegments(t, goal, active, onPick) {
    const items = [{ key: "", label: "不绑定" }, ...(goal?.results ?? []).map((r) => ({ key: r.id, label: r.title }))];
    return segRow(items, active, t, "bind", onPick);
  }

  renderDialog(_cx) {
    const t = theme(), p = blockProps();
    const cancel = button("cancel", "取消", t, () => this.close(), { disabled: this.busy });
    const goal = this.goal ?? p.goal;

    if (p.role === "goal") {
      const editing = Boolean(p.goal);
      const go = (_e, cx) => cx.spawn(async (cx) => this.doSaveGoal(cx));
      const statusRow = segRow(
        GOAL_STATUSES.map((s) => ({ key: s, label: GOAL_STATUS_LABEL[s] })),
        this.status, t, "g-status", (key, cx) => { this.status = key; cx.notify(); });
      return this.dialog(t, editing ? "编辑目标" : "新建目标",
        "目标是「要什么」。验收标准写在工作项上，证据挂在条款上。",
        [label("标题", t), inputBox("g-title", this.titleIn, t),
          label("目标描述", t), textBox("g-intent", this.intentIn, t),
          label("不做什么", t), textBox("g-nongoals", this.nonGoalsIn, t),
          label("截止", t), inputBox("g-due", this.dueIn, t),
          label("目标状态", t), statusRow],
        [editing ? button("g-del", "删除目标", t, (_e, cx) => cx.spawn(async (cx) => this.doDeleteGoal(cx)),
          { kind: "danger", disabled: this.busy }) : null,
          cancel,
          button("g-save", this.busy ? "保存中…" : "保存", t, go, { kind: "solid", disabled: this.busy })].filter(Boolean));
    }

    if (p.role === "result") {
      const editing = Boolean(p.result);
      const go = (_e, cx) => cx.spawn(async (cx) => this.doSaveResult(cx));
      const statusRow = segRow(
        STATUSES.map((s) => ({ key: s, label: STATUS_LABEL[s] })),
        this.status, t, "r-seg", (key, cx) => { this.status = key; cx.notify(); });
      const verified = button("r-verified", this.verified ? "已人工验收 ✓" : "已人工验收", t,
        (_e, cx) => { this.verified = !this.verified; cx.notify(); },
        { kind: this.verified ? "solid" : undefined });
      return this.dialog(t, editing ? "编辑工作项" : "加一条工作项",
        "验收标准是「凭什么算做完」；完成要填证据，或勾上「已人工验收」。",
        [label("标题", t), inputBox("r-title", this.titleIn, t),
          label("验收标准", t), textBox("r-criteria", this.criteriaIn, t),
          label("证据", t), inputBox("r-evidence", this.evidenceIn, t),
          label("状态", t), statusRow,
          h_flex().gap(6).items_center().child(verified)],
        [editing ? button("r-del", "删除", t, (_e, cx) => cx.spawn(async (cx) => this.doDeleteResult(cx)),
          { kind: "danger", disabled: this.busy }) : null,
          button("r-insert", "插入终端", t, (_e, cx) => this.insertFromForm(cx), { icon: "insert" }),
          cancel,
          button("r-save", this.busy ? "保存中…" : "保存", t, go, { kind: "solid", disabled: this.busy })].filter(Boolean));
    }

    if (p.role === "contract") {
      const contract = contractOf(goal);
      const rows = contract.criteria.map(({ criterion, bound }) => v_flex().px(8).py(6).gap(4).rounded(8).bg(t.raised)
        .child(h_flex().gap(6).items_center().min_w(0)
          .child(chip(CHECK_STATUS_LABEL[criterion.status], checkColor(t, criterion.status), t))
          .child(div().flex_1().min_w(0).text_size(S().small).child(criterion.description))
          .child(link(`cc-edit-${criterion.id}`, "改", t,
            (_e, cx) => this.openCriterionDialog(cx, goal, criterion, criterion.resultId))))
        .child(div().text_size(S().tiny).text_color(t.dim)
          .child(bound ? `绑定：${bound.title}` : "未绑定工作项")));
      const newDesc = this.newDesc;
      const addRow = v_flex().gap(6)
        .child(inputBox("cc-new", newDesc, t))
        .child(h_flex().gap(6).items_center()
          .child(button("cc-add", "加一条条款", t, (_e, cx) => cx.spawn(async (cx) => {
            const problem = titleProblem(newDesc.value());
            if (problem) { this.err = problem; return cx.notify(); }
            const { state } = await this.load();
            await writeState(upsertCriterion(state, goal.id, {
              id: newId("c"), description: newDesc.value().trim(), status: "unverified", resultId: "",
            }));
            setShared(CHANGED, { at: Date.now() });
            await this.refreshGoal(cx);
          }))));
      return this.dialog(t, "验收合同",
        "目标级合同：目标是什么、不做什么，每条凭什么算过。",
        [label("目标", t), div().px(2).text_size(S().small).text_color(t.muted).child(contract.objective || "（没写）"),
          label("不做什么", t), div().px(2).text_size(S().small).text_color(t.muted).child(contract.nonGoals || "（没写）"),
          label("验收条款", t),
          rows.length ? v_flex().gap(2).children(rows) : div().px(2).text_size(S().small).text_color(t.dim).child("还没有条款"),
          label("加一条条款", t), addRow],
        [cancel]);
    }

    if (p.role === "criterion") {
      const editing = Boolean(p.criterion);
      const criterion = p.criterion;
      const statusRow = segRow(
        CHECK_STATUSES.map((s) => ({ key: s, label: CHECK_STATUS_LABEL[s] })),
        this.status, t, "c-seg", (key, cx) => { this.status = key; cx.notify(); });
      const verified = button("c-verified", this.verified ? "已人工验收 ✓" : "已人工验收", t,
        (_e, cx) => { this.verified = !this.verified; cx.notify(); },
        { kind: this.verified ? "solid" : undefined });
      const entries = criterion ? ledgerOf(goal, { type: "criterion", id: criterion.id }) : [];
      return this.dialog(t, editing ? "编辑验收条款" : "加一条验收条款",
        "条款过了要有证据，或者你亲自勾「已人工验收」。",
        [label("条款", t), inputBox("c-desc", this.descIn, t),
          label("绑定工作项", t), this.bindSegments(t, goal, this.bindId, (key, cx) => { this.bindId = key; cx.notify(); }),
          label("状态", t), statusRow,
          label("备注", t), inputBox("c-note", this.noteIn, t),
          h_flex().gap(6).items_center().child(verified),
          label("证据", t),
          entries.length
            ? v_flex().gap(2).children(entries.map((e) => v_flex().px(8).py(5).gap(4).rounded(7).bg(t.raised)
              .child(h_flex().gap(6).items_center().min_w(0)
                .child(chip(EVIDENCE_KIND_LABEL[e.kind], t.ansi2, t))
                .child(div().flex_1().min_w(0).truncate().text_size(S().small).child(e.ref))
                .child(link(`c-ev-del-${e.id}`, "删掉", t, (_e, cx) => cx.spawn(async (cx) => {
                  const { state } = await this.load();
                  await writeState(removeLedger(state, goal.id, e.id));
                  setShared(CHANGED, { at: Date.now() });
                  await this.refreshGoal(cx);
                }))))))
            : div().px(2).text_size(S().small).text_color(t.dim).child("还没有证据"),
          h_flex().gap(6).items_center()
            .child(inputBox("c-ref", this.refIn, t))
            .child(button("c-ev-add", "挂上", t, (_e, cx) => cx.spawn(async (cx) => {
              const ref = this.refIn.value().trim();
              if (!ref) { this.err = "写上证据：文件路径、路径:行号 或截图路径"; return cx.notify(); }
              const { state } = await this.load();
              await writeState(addLedger(state, goal.id, {
                kind: guessKind(ref), ref, note: "", targetType: "criterion", targetId: criterion?.id ?? "",
              }));
              setShared(CHANGED, { at: Date.now() });
              this.refIn = InputState.new({ placeholder: "文件路径、路径:行号 或截图路径" });
              await this.refreshGoal(cx);
            })))],
        [editing ? button("c-del", "删除", t, (_e, cx) => cx.spawn(async (cx) => this.doDeleteCriterion(cx)),
          { kind: "danger", disabled: this.busy }) : null,
          cancel,
          button("c-save", this.busy ? "保存中…" : "保存", t,
            (_e, cx) => cx.spawn(async (cx) => this.doSaveCriterion(cx)), { kind: "solid", disabled: this.busy })].filter(Boolean));
    }

    if (p.role === "gate") {
      const kindRow = segRow(
        GATE_KINDS.map((s) => ({ key: s, label: GATE_KIND_LABEL[s] })),
        this.kind, t, "gate-kind", (key, cx) => { this.kind = key; cx.notify(); });
      const rows = (goal?.gates ?? []).map((gate) => v_flex().px(8).py(6).gap(4).rounded(8).bg(t.raised)
        .child(h_flex().gap(6).items_center().min_w(0)
          .child(chip(GATE_STATUS_LABEL[gate.status], gate.status === "pending" ? t.ansi2 : t.muted, t))
          .child(div().flex_1().min_w(0).truncate().text_size(S().small).child(gate.title))
          .when(gate.status === "pending", (el) => el.children([
            button(`gate-ok-${gate.id}`, "放行", t, (_e, cx) => cx.spawn(async (cx) => {
              const { state } = await this.load();
              await writeState(decideGate(state, goal.id, gate.id, "approved"));
              setShared(CHANGED, { at: Date.now() });
              await this.refreshGoal(cx);
            })),
            button(`gate-no-${gate.id}`, "否决", t, (_e, cx) => cx.spawn(async (cx) => {
              const { state } = await this.load();
              await writeState(decideGate(state, goal.id, gate.id, "rejected"));
              setShared(CHANGED, { at: Date.now() });
              await this.refreshGoal(cx);
            })),
          ])))
        .child(h_flex().gap(8).items_center()
          .child(div().flex_1().min_w(0).text_size(S().tiny).text_color(t.dim)
            .child(`${GATE_KIND_LABEL[gate.kind]}${gate.note ? ` · ${gate.note}` : ""}`))
          .child(link(`gate-del-${gate.id}`, "删掉", t, (_e, cx) => cx.spawn(async (cx) => {
            const { state } = await this.load();
            await writeState(removeGate(state, goal.id, gate.id));
            setShared(CHANGED, { at: Date.now() });
            await this.refreshGoal(cx);
          })))));
      return this.dialog(t, "人工闸门",
        "到闸门就停下来等你。放行之前，这条不算完成。",
        [label("闸门类型", t), kindRow,
          label("挂到哪个工作项", t), this.bindSegments(t, goal, this.bindId, (key, cx) => { this.bindId = key; cx.notify(); }),
          label("要你点头的事", t), inputBox("gate-title", this.titleIn, t),
          label("备注", t), inputBox("gate-note", this.noteIn, t),
          h_flex().gap(6).items_center()
            .child(button("gate-add", "加一个闸门", t, (_e, cx) => cx.spawn(async (cx) => this.doAddGate(cx)), { kind: "solid" })),
          label("已有的闸门", t),
          rows.length ? v_flex().gap(2).children(rows) : div().px(2).text_size(S().small).text_color(t.dim).child("还没有闸门")],
        [cancel]);
    }

    if (p.role === "decision") {
      const scopeRow = segRow(
        DECISION_SCOPES.map((s) => ({ key: s, label: DECISION_SCOPE_LABEL[s] })),
        this.scope, t, "dec-scope", (key, cx) => { this.scope = key; cx.notify(); });
      const kindRow = segRow(
        DECISION_KINDS.map((s) => ({ key: s, label: DECISION_KIND_LABEL[s] })),
        this.kind, t, "dec-kind", (key, cx) => { this.kind = key; cx.notify(); });
      const outcomeRow = segRow(
        [{ key: "", label: "先不拍" }, ...DECISION_OUTCOMES.map((s) => ({ key: s, label: DECISION_OUTCOME_LABEL[s] }))],
        this.outcome, t, "dec-out", (key, cx) => { this.outcome = key; cx.notify(); });
      const rows = (goal?.decisions ?? []).map((decision) => v_flex().px(8).py(6).gap(4).rounded(8).bg(t.raised)
        .child(h_flex().gap(6).items_center().min_w(0)
          .child(chip(DECISION_SCOPE_LABEL[decision.scope], t.ansi2, t))
          .child(div().flex_1().min_w(0).truncate().text_size(S().small).child(decision.title))
          .child(div().flex_none().text_size(S().tiny).text_color(decision.outcome ? t.muted : t.ansi2)
            .child(decision.outcome ? DECISION_OUTCOME_LABEL[decision.outcome] : "等你拍板")))
        .child(h_flex().gap(8).items_center()
          .child(div().flex_1().min_w(0).text_size(S().tiny).text_color(t.dim)
            .child(`${DECISION_KIND_LABEL[decision.kind]}${decision.note ? ` · ${decision.note}` : ""}`))
          .when(!decision.outcome, (el) => el.children(DECISION_OUTCOMES.map((o) => button(`dec-${decision.id}-${o}`,
            DECISION_OUTCOME_LABEL[o], t, (_e, cx) => cx.spawn(async (cx) => {
              const { state } = await this.load();
              await writeState(settleDecision(state, goal.id, decision.id, o));
              setShared(CHANGED, { at: Date.now() });
              await this.refreshGoal(cx);
            })))))
          .child(link(`dec-del-${decision.id}`, "删掉", t, (_e, cx) => cx.spawn(async (cx) => {
            const { state } = await this.load();
            await writeState(removeDecision(state, goal.id, decision.id));
            setShared(CHANGED, { at: Date.now() });
            await this.refreshGoal(cx);
          })))));
      return this.dialog(t, "决策作用域",
        "决定按哪一层生效：单次动作、工作线、目标、项目还是全局。",
        [label("作用域", t), scopeRow,
          label("决策类型", t), kindRow,
          label("结论", t), outcomeRow,
          label("要拍板的事", t), inputBox("dec-title", this.titleIn, t),
          label("备注", t), inputBox("dec-note", this.noteIn, t),
          h_flex().gap(6).items_center()
            .child(button("dec-add", "记一条决策", t, (_e, cx) => cx.spawn(async (cx) => this.doAddDecision(cx)), { kind: "solid" })),
          label("已有的决策", t),
          rows.length ? v_flex().gap(2).children(rows) : div().px(2).text_size(S().small).text_color(t.dim).child("还没有决策")],
        [cancel]);
    }

    if (p.role === "ledger") {
      const kindRow = segRow(
        EVIDENCE_KINDS.map((s) => ({ key: s, label: EVIDENCE_KIND_LABEL[s] })),
        this.evKind, t, "ev-kind", (key, cx) => { this.evKind = key; cx.notify(); });
      const targetItems = [
        { key: "goal", label: "目标", type: "goal", id: goal?.id ?? "" },
        ...(goal?.results ?? []).map((r) => ({ key: r.id, label: r.title, type: "result", id: r.id })),
        ...(goal?.criteria ?? []).map((c) => ({ key: c.id, label: c.description, type: "criterion", id: c.id })),
      ];
      const targetRow = segRow(targetItems.map((it) => ({ key: `${it.type}:${it.id}`, label: it.label })),
        `${this.targetType}:${this.targetId}`, t, "ev-target", (key, cx) => {
          const hit = targetItems.find((it) => `${it.type}:${it.id}` === key);
          if (hit) { this.targetType = hit.type; this.targetId = hit.id; }
          cx.notify();
        });
      const entries = ledgerOf(goal, this.targetType === "goal" && !this.targetId ? null : { type: this.targetType, id: this.targetId });
      const rows = entries.map((e) => v_flex().px(8).py(5).gap(4).rounded(7).bg(t.raised)
        .child(h_flex().gap(6).items_center().min_w(0)
          .child(chip(EVIDENCE_KIND_LABEL[e.kind], t.ansi2, t))
          .child(div().flex_1().min_w(0).truncate().text_size(S().small).child(e.ref))
          .child(link(`ev-del-${e.id}`, "删掉", t, (_e, cx) => cx.spawn(async (cx) => {
            const { state } = await this.load();
            await writeState(removeLedger(state, goal.id, e.id));
            setShared(CHANGED, { at: Date.now() });
            await this.refreshGoal(cx);
          }))))
        .when(Boolean(e.note), (el) => el.child(div().text_size(S().tiny).text_color(t.dim).child(e.note))));
      return this.dialog(t, "证据账本",
        "每条证据挂在目标、工作项或验收条款上：文件路径、路径:行号 或截图路径。",
        [label("证据类型", t), kindRow,
          label("挂到", t), targetRow,
          label("证据", t), inputBox("ev-ref", this.refIn, t),
          label("说明", t), inputBox("ev-note", this.noteIn, t),
          h_flex().gap(6).items_center()
            .child(button("ev-add", "挂上证据", t, (_e, cx) => cx.spawn(async (cx) => this.doAddLedger(cx)), { kind: "solid" })),
          label("账本", t),
          rows.length ? v_flex().gap(2).children(rows) : div().px(2).text_size(S().small).text_color(t.dim).child("还没有证据")],
        [cancel]);
    }

    return div();
  }
}
