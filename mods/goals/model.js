// A goal, the work under it, the acceptance contract that closes it, the gates
// that stop it, and the evidence behind every verdict.
//
// No Herdr imports here, so the tests run this file under plain Node.
//
// The rule this file exists to enforce: work is done only when it carries
// evidence or a human signed it off, a criterion is accepted only when it
// carries evidence, and a goal is achieved only when its criteria are
// accepted. Nobody — agent included — declares victory by saying so. That is
// the LoopX part we took (see docs/LoopX调研.md §6), expanded to the whole
// core set Musey asked for on 2026-12-09.

// ---- 目标状态 ----
export const GOAL_STATUSES = ["active", "paused", "done", "dropped"];
export const GOAL_STATUS_LABEL = {
  active: "进行中", paused: "暂停", done: "已完成", dropped: "已放弃",
};

// ---- 待办状态机 ----
// 与 mods/projects 同一套中文词：两个面板并排看，进行中 / 受阻 / 已完成 必须是同一个意思。
// Herdr 禁止跨 mod import，所以词典在两个 mod 里各写一份。
export const STATUSES = ["todo", "doing", "blocked", "deferred", "done"];
export const STATUS_LABEL = {
  todo: "待办", doing: "进行中", blocked: "受阻", deferred: "搁置", done: "已完成",
};

// 旧值与别处写法都吃：in_progress 等同 doing，其它认不出的当 todo。
const STATUS_ALIASES = {
  todo: "todo", pending: "todo",
  doing: "doing", in_progress: "doing", inprogress: "doing", active: "doing", started: "doing",
  blocked: "blocked", block: "blocked", stuck: "blocked",
  deferred: "deferred", defer: "deferred", paused: "deferred",
  done: "done", complete: "done", completed: "done", finished: "done",
};

const statusOf = (value) => STATUS_ALIASES[text(value).trim().toLowerCase()] ?? null;

export function normalizeStatus(value) {
  return statusOf(value) ?? "todo";
}

// ---- 验收条款的细粒度状态 ----
export const CHECK_STATUSES = ["unverified", "partial", "failed", "held", "stale", "accepted"];
export const CHECK_STATUS_LABEL = {
  unverified: "待验", partial: "部分通过", failed: "未通过",
  held: "等你确认", stale: "依据过期", accepted: "已验收",
};

// ---- 人工闸门 ----
export const GATE_KINDS = ["owner", "safety", "publication", "private"];
export const GATE_KIND_LABEL = {
  owner: "负责人确认", safety: "安全", publication: "对外发布", private: "私密数据",
};
const GATE_STATUSES = ["pending", "approved", "rejected"];
export const GATE_STATUS_LABEL = { pending: "等你确认", approved: "已放行", rejected: "已否决" };

// ---- 决策作用域 ----
export const DECISION_SCOPES = ["action", "lane", "goal", "project", "global"];
export const DECISION_SCOPE_LABEL = {
  action: "单次动作", lane: "工作线", goal: "目标", project: "项目", global: "全局",
};
export const DECISION_KINDS = ["write", "scope", "resource", "production", "public", "direction", "other"];
export const DECISION_KIND_LABEL = {
  write: "写入", scope: "范围", resource: "资源", production: "生产",
  public: "对外", direction: "方向", other: "其它",
};
export const DECISION_OUTCOMES = ["approve", "reject", "cancel"];
export const DECISION_OUTCOME_LABEL = { approve: "批准", reject: "否决", cancel: "取消" };

// ---- 证据账本 ----
export const EVIDENCE_KINDS = ["file", "line", "shot", "text"];
export const EVIDENCE_KIND_LABEL = { file: "文件", line: "行号", shot: "截图", text: "说明" };
const EVIDENCE_TARGETS = ["goal", "result", "criterion"];
export const EVIDENCE_TARGET_LABEL = { goal: "目标", result: "工作项", criterion: "验收条款" };

export const FILTERS = [
  { key: "all", label: "全部" },
  { key: "todo", label: "待办" },
  { key: "doing", label: "进行中" },
  { key: "done", label: "已完成" },
];

// The layers of the workbench (LoopX: Direction / Needs you / Now / Results).
export const VIEWS = [
  { key: "overview", label: "总览" },
  { key: "registry", label: "登记表" },
  { key: "needs", label: "需要你" },
  { key: "now", label: "现在" },
  { key: "results", label: "结果" },
];

// A result that has a written acceptance criterion but has not moved for a
// week is the one worth looking at: the bar is set, nobody started.
export const STUCK_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

export const newId = (prefix) =>
  `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const emptyState = () => ({ version: 1, goals: [] });

const text = (v) => (typeof v === "string" ? v : v == null ? "" : String(v));
const stamp = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

const normCheck = (c) => ({
  id: text(c?.id) || newId("c"),
  description: text(c?.description).trim(),
  status: CHECK_STATUSES.includes(c?.status) ? c.status : "unverified",
  note: text(c?.note).trim(),
  resultId: text(c?.resultId).trim(),
  verifiedBy: text(c?.verifiedBy).trim(),
  updatedAt: stamp(c?.updatedAt),
});

const normGate = (g) => ({
  id: text(g?.id) || newId("gate"),
  kind: GATE_KINDS.includes(g?.kind) ? g.kind : "owner",
  title: text(g?.title).trim(),
  resultId: text(g?.resultId).trim(),
  criterionId: text(g?.criterionId).trim(),
  status: GATE_STATUSES.includes(g?.status) ? g.status : "pending",
  note: text(g?.note).trim(),
  decidedBy: text(g?.decidedBy).trim(),
  decidedAt: stamp(g?.decidedAt),
  createdAt: stamp(g?.createdAt),
});

const normDecision = (d) => ({
  id: text(d?.id) || newId("d"),
  scope: DECISION_SCOPES.includes(d?.scope) ? d.scope : "action",
  kind: DECISION_KINDS.includes(d?.kind) ? d.kind : "other",
  title: text(d?.title).trim(),
  note: text(d?.note).trim(),
  outcome: DECISION_OUTCOMES.includes(d?.outcome) ? d.outcome : "",
  decidedBy: text(d?.decidedBy).trim(),
  at: stamp(d?.at),
});

const normLedger = (e) => ({
  id: text(e?.id) || newId("e"),
  kind: EVIDENCE_KINDS.includes(e?.kind) ? e.kind : "file",
  ref: text(e?.ref).trim(),
  note: text(e?.note).trim(),
  targetType: EVIDENCE_TARGETS.includes(e?.targetType) ? e.targetType : "goal",
  targetId: text(e?.targetId).trim(),
  at: stamp(e?.at),
});

const normResult = (r) => ({
  id: text(r?.id) || newId("r"),
  title: text(r?.title).trim(),
  criteria: text(r?.criteria).trim(),
  evidence: text(r?.evidence).trim(),
  verifiedBy: text(r?.verifiedBy).trim(),
  status: normalizeStatus(r?.status),
  createdAt: stamp(r?.createdAt),
  updatedAt: stamp(r?.updatedAt),
});

const normGoal = (g) => {
  const status = GOAL_STATUSES.includes(g?.status) ? g.status : "active";
  return {
    id: text(g?.id) || newId("g"),
    title: text(g?.title).trim(),
    intent: text(g?.intent).trim(),
    nonGoals: text(g?.nonGoals).trim(),
    due: text(g?.due).trim(),
    status,
    done: status === "done",
    createdAt: stamp(g?.createdAt),
    updatedAt: stamp(g?.updatedAt),
    results: Array.isArray(g?.results) ? g.results.map(normResult) : [],
    criteria: Array.isArray(g?.criteria) ? g.criteria.map(normCheck) : [],
    gates: Array.isArray(g?.gates) ? g.gates.map(normGate) : [],
    decisions: Array.isArray(g?.decisions) ? g.decisions.map(normDecision) : [],
    ledger: Array.isArray(g?.ledger) ? g.ledger.map(normLedger) : [],
  };
};

// The file on disk. A broken or newer file reads as an empty list rather than
// throwing the panel away.
export function parseState(text_) {
  let raw;
  try { raw = JSON.parse(text_); } catch { return emptyState(); }
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.goals)) return emptyState();
  return { version: 1, goals: raw.goals.map(normGoal) };
}

export const serializeState = (state) => `${JSON.stringify({
  version: 1,
  goals: (state?.goals ?? []).map(normGoal),
}, null, 2)}\n`;

export const goalOf = (state, id) => (state?.goals ?? []).find((g) => g.id === id) ?? null;

export const resultOf = (state, goalId, resultId) =>
  goalOf(state, goalId)?.results.find((r) => r.id === resultId) ?? null;

export const criterionOf = (state, goalId, criterionId) =>
  goalOf(state, goalId)?.criteria.find((c) => c.id === criterionId) ?? null;

export const titleProblem = (title) => (text(title).trim() ? null : "写个标题");

export const criteriaProblem = (criteria) => (text(criteria).trim() ? null : "写上验收标准：凭什么算做完");

// The bar for calling a result done.
export const doneProblem = (result) =>
  (text(result?.evidence).trim() || text(result?.verifiedBy).trim())
    ? null
    : "完成要填证据，或勾上「已人工验收」";

export const canComplete = (result) => doneProblem(result) === null;

// Stuck is derived, never stored: a result whose criterion is written but
// which has not moved for a week.
export const isStuck = (result, now = Date.now()) =>
  result?.status === "todo"
  && text(result?.criteria).trim() !== ""
  && now - stamp(result?.updatedAt) >= STUCK_AFTER_MS;

export function summary(state, now = Date.now()) {
  const goals = state?.goals ?? [];
  const results = goals.flatMap((g) => g.results ?? []);
  return {
    goals: goals.length,
    results: results.length,
    done: results.filter((r) => r.status === "done").length,
    stuck: results.filter((r) => isStuck(r, now)).length,
  };
}

// ---- 目标登记表 / 汇总 ----

// What one goal looks like in the registry table and in the goal header.
export function goalProgress(goal) {
  const results = goal?.results ?? [];
  const criteria = goal?.criteria ?? [];
  const gates = goal?.gates ?? [];
  return {
    todos: results.length,
    done: results.filter((r) => r.status === "done").length,
    doing: results.filter((r) => r.status === "doing").length,
    blocked: results.filter((r) => r.status === "blocked").length,
    criteria: criteria.length,
    accepted: criteria.filter((c) => c.status === "accepted").length,
    gates: gates.length,
    pending: gates.filter((g) => g.status === "pending").length,
    decisions: (goal?.decisions ?? []).filter((d) => !d.outcome).length,
  };
}

// The registry: one row per goal, everything needed to see the whole picture.
export function registry(state) {
  return (state?.goals ?? []).map((goal) => ({
    goal,
    ...goalProgress(goal),
    evidence: (goal?.ledger ?? []).length,
  }));
}

// The acceptance contract of a goal: the objective, what is not in scope, and
// every criterion with the work item it is bound to.
export function contractOf(goal) {
  const results = goal?.results ?? [];
  return {
    objective: text(goal?.intent).trim(),
    nonGoals: text(goal?.nonGoals).trim(),
    criteria: (goal?.criteria ?? []).map((criterion) => ({
      criterion,
      bound: results.find((r) => r.id === criterion.resultId) ?? null,
    })),
  };
}

// The evidence ledger, newest first, optionally for one target.
export function ledgerOf(goal, target) {
  const entries = goal?.ledger ?? [];
  const hit = target
    ? entries.filter((e) => e.targetType === target.type && e.targetId === target.id)
    : entries;
  return hit.slice().sort((a, b) => b.at - a.at);
}

const hasEvidence = (goal, type, id) =>
  (goal?.ledger ?? []).some((e) => e.targetType === type && e.targetId === id);

// ---- 需要人动手的东西 ----

export function needsYou(state) {
  const out = { gates: [], criteria: [], decisions: [], blocked: [] };
  for (const goal of state?.goals ?? []) {
    for (const gate of goal.gates ?? []) {
      if (gate.status === "pending") out.gates.push({ goal, gate });
    }
    for (const decision of goal.decisions ?? []) {
      if (!decision.outcome) out.decisions.push({ goal, decision });
    }
    for (const criterion of goal.criteria ?? []) {
      if (criterion.status === "held" || criterion.status === "failed") {
        out.criteria.push({ goal, criterion });
      }
    }
    for (const result of goal.results ?? []) {
      if (result.status === "blocked") out.blocked.push({ goal, result });
    }
  }
  return out;
}

// The count the summary strip shows next to 等你.
export function attention(state) {
  const n = needsYou(state);
  return {
    gates: n.gates.length,
    criteria: n.criteria.length,
    decisions: n.decisions.length,
    blocked: n.blocked.length,
    total: n.gates.length + n.criteria.length + n.decisions.length + n.blocked.length,
  };
}

// ---- 完成门槛 ----

// Why this work item cannot be called done yet.
export function todoBlockers(result, goal) {
  const out = [];
  if (!text(result?.evidence).trim() && !text(result?.verifiedBy).trim()) {
    out.push("完成要填证据，或勾上「已人工验收」");
  }
  for (const gate of goal?.gates ?? []) {
    if (gate.status === "pending" && gate.resultId === result?.id) out.push(`闸门等你确认：${gate.title}`);
  }
  for (const criterion of goal?.criteria ?? []) {
    if (criterion.resultId === result?.id && criterion.status !== "accepted") {
      out.push(`验收条款没过：${criterion.description}`);
    }
  }
  return out;
}

// Why this criterion cannot be accepted yet.
export function criterionBlockers(criterion, goal) {
  const out = [];
  const has = hasEvidence(goal, "criterion", criterion?.id) || text(criterion?.verifiedBy).trim();
  if (!has) out.push("验收要挂证据，或勾上「已人工验收」");
  for (const gate of goal?.gates ?? []) {
    if (gate.status === "pending" && gate.criterionId === criterion?.id) {
      out.push(`闸门等你确认：${gate.title}`);
    }
  }
  return out;
}

// Why this goal cannot be called achieved.
export function goalBlockers(goal) {
  const p = goalProgress(goal);
  const out = [];
  if (p.todos > 0 && p.done < p.todos) out.push(`还有 ${p.todos - p.done} 项工作没做完`);
  if (p.criteria > 0 && p.accepted < p.criteria) out.push(`还有 ${p.criteria - p.accepted} 条验收条款没过`);
  if (p.pending > 0) out.push(`还有 ${p.pending} 个闸门等你确认`);
  return out;
}

// ---- 搜索与过滤 ----

const hay = (s) => text(s).toLowerCase();

// The goals and results the panel shows, for a search string and a status.
// With no filter at all everything is shown.
export function filterGoals(state, { query = "", status = "all" } = {}) {
  const q = hay(query).trim();
  const goals = (state?.goals ?? []).map((goal) => {
    const hitGoal = !q || hay(goal.title).includes(q) || hay(goal.intent).includes(q);
    const results = (goal.results ?? []).filter((r) => {
      if (status !== "all" && r.status !== status) return false;
      if (!q) return true;
      return hitGoal
        || hay(r.title).includes(q)
        || hay(r.criteria).includes(q)
        || hay(r.evidence).includes(q);
    });
    return { goal, results };
  });
  if (status === "all" && !q) return goals;
  return goals.filter((g) => g.results.length > 0);
}

// The text that goes into the terminal: what to do, how it is judged, and
// what already backs it.
export function insertText(goal, result) {
  const lines = [`【目标】${text(goal?.title)}`];
  if (text(goal?.intent).trim()) lines.push(`【目标描述】${text(goal?.intent).trim()}`);
  lines.push(`【结果】${text(result?.title)}`);
  lines.push(`【验收标准】${text(result?.criteria)}`);
  if (text(result?.evidence).trim()) lines.push(`【证据】${text(result?.evidence).trim()}`);
  if (text(result?.verifiedBy).trim()) lines.push("【已人工验收】");
  for (const criterion of goal?.criteria ?? []) {
    if (criterion.resultId === result?.id) {
      lines.push(`【验收条款】${criterion.description}（${CHECK_STATUS_LABEL[criterion.status]}）`);
    }
  }
  for (const gate of goal?.gates ?? []) {
    if (gate.status === "pending" && gate.resultId === result?.id) lines.push(`【等你确认】${gate.title}`);
  }
  return lines.join("\n");
}

// ---- state changes, as pure functions ----

const withGoal = (state, goalId, fn) => ({
  version: 1,
  goals: (state?.goals ?? []).map((g) => (g.id === goalId ? fn(g) : g)),
});

export function upsertGoal(state, goal) {
  const now = Date.now();
  const goals = state?.goals ?? [];
  const at = goals.findIndex((g) => g.id === goal.id);
  const existing = at >= 0 ? goals[at] : {};
  const next = normGoal({
    ...existing,
    ...goal,
    createdAt: goal.createdAt ?? existing.createdAt ?? now,
    updatedAt: now,
  });
  const out = at >= 0 ? goals.slice() : [...goals, next];
  out[at >= 0 ? at : out.length - 1] = next;
  return { version: 1, goals: out };
}

export function removeGoal(state, goalId) {
  return { version: 1, goals: (state?.goals ?? []).filter((g) => g.id !== goalId) };
}

export function upsertResult(state, goalId, result) {
  return withGoal(state, goalId, (g) => {
    const results = g.results.slice();
    const at = results.findIndex((r) => r.id === result.id);
    const existing = at >= 0 ? results[at] : {};
    const next = normResult({
      ...existing,
      ...result,
      createdAt: result.createdAt ?? existing.createdAt ?? Date.now(),
      updatedAt: Date.now(),
    });
    if (at >= 0) results[at] = next;
    else results.push(next);
    return { ...g, results, updatedAt: Date.now() };
  });
}

export function removeResult(state, goalId, resultId) {
  return withGoal(state, goalId, (g) => ({
    ...g,
    results: g.results.filter((r) => r.id !== resultId),
    updatedAt: Date.now(),
  }));
}

export function setGoalStatus(state, goalId, status) {
  if (!GOAL_STATUSES.includes(status)) return state;
  return withGoal(state, goalId, (g) => ({
    ...g, status, done: status === "done", updatedAt: Date.now(),
  }));
}

export function setTodoStatus(state, goalId, resultId, status) {
  const next = statusOf(status);
  if (!next) return state;
  return withGoal(state, goalId, (g) => ({
    ...g,
    updatedAt: Date.now(),
    results: g.results.map((r) => (r.id === resultId ? { ...r, status: next, updatedAt: Date.now() } : r)),
  }));
}

export function upsertCriterion(state, goalId, criterion) {
  return withGoal(state, goalId, (g) => {
    const criteria = g.criteria.slice();
    const at = criteria.findIndex((c) => c.id === criterion.id);
    const existing = at >= 0 ? criteria[at] : {};
    const next = normCheck({ ...existing, ...criterion, updatedAt: Date.now() });
    if (at >= 0) criteria[at] = next;
    else criteria.push(next);
    return { ...g, criteria, updatedAt: Date.now() };
  });
}

export function removeCriterion(state, goalId, criterionId) {
  return withGoal(state, goalId, (g) => ({
    ...g,
    criteria: g.criteria.filter((c) => c.id !== criterionId),
    updatedAt: Date.now(),
  }));
}

export function setCriterionStatus(state, goalId, criterionId, status) {
  if (!CHECK_STATUSES.includes(status)) return state;
  return withGoal(state, goalId, (g) => ({
    ...g,
    updatedAt: Date.now(),
    criteria: g.criteria.map((c) => (c.id === criterionId ? { ...c, status, updatedAt: Date.now() } : c)),
  }));
}

export function addGate(state, goalId, gate) {
  return withGoal(state, goalId, (g) => ({
    ...g,
    gates: [...g.gates, normGate({ ...gate, createdAt: Date.now() })],
    updatedAt: Date.now(),
  }));
}

export function decideGate(state, goalId, gateId, outcome) {
  if (!["approved", "rejected"].includes(outcome)) return state;
  return withGoal(state, goalId, (g) => ({
    ...g,
    updatedAt: Date.now(),
    gates: g.gates.map((gate) => (gate.id === gateId
      ? { ...gate, status: outcome, decidedBy: "owner", decidedAt: Date.now() }
      : gate)),
  }));
}

export function removeGate(state, goalId, gateId) {
  return withGoal(state, goalId, (g) => ({
    ...g, gates: g.gates.filter((gate) => gate.id !== gateId), updatedAt: Date.now(),
  }));
}

export function addDecision(state, goalId, decision) {
  return withGoal(state, goalId, (g) => ({
    ...g,
    decisions: [...g.decisions, normDecision({ ...decision, at: Date.now() })],
    updatedAt: Date.now(),
  }));
}

export function settleDecision(state, goalId, decisionId, outcome) {
  if (!DECISION_OUTCOMES.includes(outcome)) return state;
  return withGoal(state, goalId, (g) => ({
    ...g,
    updatedAt: Date.now(),
    decisions: g.decisions.map((decision) => (decision.id === decisionId
      ? { ...decision, outcome, decidedBy: "owner" }
      : decision)),
  }));
}

export function removeDecision(state, goalId, decisionId) {
  return withGoal(state, goalId, (g) => ({
    ...g, decisions: g.decisions.filter((d) => d.id !== decisionId), updatedAt: Date.now(),
  }));
}

export function addLedger(state, goalId, entry) {
  return withGoal(state, goalId, (g) => ({
    ...g,
    ledger: [...g.ledger, normLedger({ ...entry, at: Date.now() })],
    updatedAt: Date.now(),
  }));
}

export function removeLedger(state, goalId, entryId) {
  return withGoal(state, goalId, (g) => ({
    ...g, ledger: g.ledger.filter((e) => e.id !== entryId), updatedAt: Date.now(),
  }));
}
