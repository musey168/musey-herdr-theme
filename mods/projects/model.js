// What a project is, what a requirement inside it is, and how a requirement that was
// handed to an agent comes back.
//
// No Herdr imports here, so the tests run this file under plain Node
// (node --test mods/projects/).
//
// A project is a local folder, a name, one line about it and a colour. A requirement is a
// line a person wrote: a title, an optional description, one of five states, a priority and
// two timestamps. A requirement can also be handed to a terminal: that leaves a "dispatch"
// mark on it (which terminal, when), and the agent's own plan later moves the state on.

// The five states of the list. 阻塞 and 待验收 sit next to the three old ones because a
// hand-written list needs to say "stuck" and "waiting for me to look at it".
export const STATUSES = ["todo", "in_progress", "blocked", "review", "done"];

// The states, in the panel's own words. Same words as the goals panel (mods/goals): the
// two panels are read side by side, so 进行中 / 受阻 / 已完成 must mean the same thing in
// both. Herdr forbids one mod importing another, so the dictionary is written out here too.
export const STATUS_LABEL = {
  todo: "待办", in_progress: "进行中", blocked: "受阻", review: "待验收", done: "已完成",
};

// The glyph each state gets. Different from the 待办 panel's ○◐● on purpose: these are
// the person's lines, not the agent's steps.
export const MARK = { todo: "□", in_progress: "◑", blocked: "!", review: "◍", done: "✓" };

// Clicking the glyph walks this list. 阻塞 is left out: nobody wants to end up blocked by
// accident, so it is picked on purpose, in the detail or the form.
export const CYCLE = ["todo", "in_progress", "review", "done"];

// How urgent a requirement is.
export const PRIORITIES = ["low", "normal", "high", "urgent"];
export const PRIORITY_LABEL = { low: "低", normal: "中", high: "高", urgent: "紧急" };

// The colours a project can be marked with. Plain hex, so they work in both themes.
export const COLORS = ["#7c5cff", "#2f9e6e", "#d9822b", "#d9534f", "#3a8bd4", "#8a8f98"];

export function normalizeStatus(value) {
  const s = String(value ?? "").trim().toLowerCase();
  if (s === "in_progress" || s === "inprogress" || s === "doing" || s === "active" || s === "started") return "in_progress";
  if (s === "blocked" || s === "block" || s === "stuck" || s === "blocker") return "blocked";
  if (s === "review" || s === "in_review" || s === "inreview" || s === "pending_review") return "review";
  if (s === "done" || s === "complete" || s === "completed" || s === "finished" || s === "closed") return "done";
  return "todo";
}

export function normalizePriority(value) {
  const s = String(value ?? "").trim().toLowerCase();
  if (s === "low" || s === "p3" || s === "低") return "low";
  if (s === "high" || s === "p1" || s === "高") return "high";
  if (s === "urgent" || s === "p0" || s === "紧急") return "urgent";
  return "normal";
}

export const statusLabel = (status) => STATUS_LABEL[normalizeStatus(status)];
export const priorityLabel = (priority) => PRIORITY_LABEL[normalizePriority(priority)];

// The next state when the state glyph is clicked.
export const nextStatus = (status) => {
  const at = CYCLE.indexOf(normalizeStatus(status));
  return CYCLE[(at < 0 ? 0 : at + 1) % CYCLE.length];
};

// Ids only have to be unique inside one file.
export function newId(prefix) {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

const stamp = (at) => (at instanceof Date ? at.toISOString() : String(at ?? new Date().toISOString()));

// What is wrong with a requirement the person is writing, or null when it is fine.
export function requirementProblem(title) {
  const t = String(title ?? "").trim();
  if (!t) return "写个标题";
  if (t.length > 80) return "标题控制在 80 个字符以内";
  return null;
}

// What is wrong with a project the person is creating, or null when it is fine.
export function projectProblem({ name, path }, taken = []) {
  const n = String(name ?? "").trim();
  if (!n) return "写个项目名";
  if (n.length > 40) return "项目名控制在 40 个字符以内";
  if (!String(path ?? "").trim()) return "选一个目录";
  if (taken.some((p) => String(p?.name ?? "").toLowerCase() === n.toLowerCase())) return `已经有叫「${n}」的项目了`;
  return null;
}

export function makeRequirement({ title, description = "", status = "todo", priority = "normal", snapshot = "" }, at) {
  const now = stamp(at);
  return {
    id: newId("r"),
    title: String(title ?? "").trim(),
    description: String(description ?? "").trim(),
    status: normalizeStatus(status),
    priority: normalizePriority(priority),
    snapshot: String(snapshot ?? "").trim(),
    dispatch: null,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

export function makeProject({ name, path, description = "", color = "" }, at) {
  const now = stamp(at);
  return {
    id: newId("p"),
    name: String(name ?? "").trim(),
    path: String(path ?? "").trim(),
    description: String(description ?? "").trim(),
    color: String(color ?? "").trim(),
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: null,
    archivedAt: null,
    requirements: [],
  };
}

// The dispatch mark a requirement carries after it was handed to a terminal.
export function makeDispatch({ address, title = "", cwd = "", log = "" }, at) {
  return {
    address: String(address ?? ""),
    title: String(title ?? ""),
    cwd: String(cwd ?? ""),
    log: String(log ?? ""),
    at: stamp(at),
    received: false,
    done: false,
  };
}

// The dispatch mark read back from disk. A broken one gives null instead of half a mark.
export function parseDispatch(raw) {
  if (!raw || typeof raw !== "object") return null;
  const address = String(raw.address ?? "").trim();
  if (!address) return null;
  return {
    address,
    title: String(raw.title ?? ""),
    cwd: String(raw.cwd ?? ""),
    log: String(raw.log ?? ""),
    at: String(raw.at ?? ""),
    received: Boolean(raw.received),
    done: Boolean(raw.done),
  };
}

// A project's file read back from disk. A broken file gives null instead of a half
// project: the panel then says so instead of showing nonsense.
export function parseProject(text) {
  let raw;
  try { raw = JSON.parse(String(text ?? "")); } catch { return null; }
  if (!raw || typeof raw !== "object") return null;
  const id = String(raw.id ?? "");
  const name = String(raw.name ?? "").trim();
  if (!id || !name) return null;
  const requirements = [];
  for (const r of Array.isArray(raw.requirements) ? raw.requirements : []) {
    if (!r || typeof r !== "object") continue;
    const title = String(r.title ?? "").trim();
    if (!title) continue;
    requirements.push({
      id: String(r.id ?? newId("r")),
      title,
      description: String(r.description ?? ""),
      status: normalizeStatus(r.status),
      priority: normalizePriority(r.priority),
      snapshot: String(r.snapshot ?? ""),
      dispatch: parseDispatch(r.dispatch),
      archivedAt: r.archivedAt ?? null,
      createdAt: String(r.createdAt ?? ""),
      updatedAt: String(r.updatedAt ?? ""),
    });
  }
  return {
    id,
    name,
    path: String(raw.path ?? ""),
    description: String(raw.description ?? ""),
    color: String(raw.color ?? ""),
    createdAt: String(raw.createdAt ?? ""),
    updatedAt: String(raw.updatedAt ?? ""),
    lastOpenedAt: raw.lastOpenedAt ?? null,
    archivedAt: raw.archivedAt ?? null,
    requirements,
  };
}

// The requirements the filter and the search leave standing.
export function filterRequirements(list, { status = "all", query = "", priority = "all", archived = false } = {}) {
  const q = String(query ?? "").trim().toLowerCase();
  const want = status === "all" ? null : normalizeStatus(status);
  const wantPriority = priority === "all" ? null : normalizePriority(priority);
  return (list ?? []).filter((r) => {
    if (archived) {
      if (!r.archivedAt) return false;
    } else if (r.archivedAt) return false;
    if (want && normalizeStatus(r.status) !== want) return false;
    if (wantPriority && normalizePriority(r.priority) !== wantPriority) return false;
    if (!q) return true;
    return String(r.title ?? "").toLowerCase().includes(q)
      || String(r.description ?? "").toLowerCase().includes(q);
  });
}

// How many requirements sit in each state; `all` counts everything. Archived ones do not
// count: they are out of the way.
export function countByStatus(list) {
  const counts = { all: 0, todo: 0, in_progress: 0, blocked: 0, review: 0, done: 0 };
  for (const r of list ?? []) {
    if (r?.archivedAt) continue;
    counts.all += 1;
    counts[normalizeStatus(r.status)] += 1;
  }
  return counts;
}

// The list with one requirement moved one place up (delta -1) or down (delta 1).
export function moveRequirement(list, id, delta) {
  const items = [...(list ?? [])];
  const from = items.findIndex((r) => r.id === id);
  if (from < 0) return items;
  const to = from + delta;
  if (to < 0 || to >= items.length) return items;
  const [item] = items.splice(from, 1);
  items.splice(to, 0, item);
  return items;
}

// The list with one requirement changed. The id and the creation time never change.
export function updateRequirement(list, id, patch, at) {
  return (list ?? []).map((r) => (r.id === id
    ? { ...r, ...patch, id: r.id, createdAt: r.createdAt, updatedAt: stamp(at) }
    : r));
}

// Archived, not deleted: the line stays in the file and can be brought back.
export function archiveRequirement(list, id, at) {
  return (list ?? []).map((r) => (r.id === id ? { ...r, archivedAt: stamp(at) } : r));
}

export const restoreRequirement = (list, id) =>
  (list ?? []).map((r) => (r.id === id ? { ...r, archivedAt: null } : r));


// When a project was last opened, in words.
export function ago(ts, at = Date.now()) {
  if (!ts) return "还没打开过";
  const t = Date.parse(ts);
  if (Number.isNaN(t)) return "";
  const s = Math.max(0, Math.floor((at - t) / 1000));
  if (s < 60) return "刚刚";
  if (s < 3600) return `${Math.floor(s / 60)} 分钟前`;
  if (s < 86400) return `${Math.floor(s / 3600)} 小时前`;
  if (s < 86400 * 2) return "昨天";
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} 天前`;
  return new Date(t).toISOString().slice(0, 10);
}

// A moment, written out.
export function clock(ts) {
  const t = Date.parse(ts);
  if (!ts || Number.isNaN(t)) return "";
  const d = new Date(t);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

// ---- The agent side ----
//
// Reading a session log lives in one place: shared/agent-log.js, which install.sh copies
// into each mod as ./agent-log.js (Herdr forbids one mod importing another). Re-exported
// here so the rest of this mod keeps importing from ./model.js.
import { planState } from "./agent-log.js";

export {
  parsePlan, planFromLog, piDirName, piTodosFromLog, planFromAnyLog, planState, planProgress,
} from "./agent-log.js";

// The state a requirement takes from the agent's plan. The state only ever moves forward:
// the panel does not push a requirement back behind the person's back.
const RANK = { todo: 0, in_progress: 1, review: 2, done: 3 };

export function syncStatus(current, plan, since = "") {
  const want = planState(plan);
  if (!want) return current;
  const now = normalizeStatus(current);
  if (now === "blocked") return now;
  // A plan written before the requirement was handed over says nothing about this
  // requirement: only a plan from after the handover counts.
  if (since && String(plan.at ?? "") <= String(since)) return now;
  if ((RANK[want] ?? 0) > (RANK[now] ?? 0)) return want;
  return now;
}

// ---- What gets handed over ----

// The snapshot: the requirement together with the project it belongs to, frozen at one
// moment. The agent gets it, and the panel keeps it, so later you can see what exactly
// was handed over.
export function makeSnapshot(project, requirement) {
  return [
    `项目：${project?.name ?? "项目"}`,
    `路径：${project?.path ?? ""}`,
    project?.description ? `项目说明：${project.description}` : null,
    `需求：${requirement?.title ?? ""}`,
    requirement?.description ? `细节：${requirement.description}` : null,
    `优先级：${priorityLabel(requirement?.priority)}`,
  ].filter(Boolean).join("\n");
}

// The text handed to the terminal. The requirement id is in it on purpose: the panel
// looks for that id in the agent's session log to know the agent really got it.
export function dispatchPrompt(project, requirement) {
  const snapshot = String(requirement?.snapshot ?? "").trim() || makeSnapshot(project, requirement);
  return [
    `【需求清单 · ${project?.name ?? "项目"}】${requirement?.title ?? ""}`,
    ...(requirement?.description ? [String(requirement.description)] : []),
    "",
    "上下文快照：",
    snapshot,
    "",
    `需求编号 ${requirement?.id ?? ""}。做完后说一声「需求 ${requirement?.id ?? ""} 完成」，或者在项目面板里勾完成。`,
  ].join("\n");
}

// The text that goes into the terminal when the requirement is only pasted, not handed over.
export function requirementPrompt(project, requirement) {
  const lines = [`【需求清单 · ${project?.name ?? "项目"}】${requirement?.title ?? ""}`];
  if (requirement?.description) lines.push(String(requirement.description));
  return lines.join("\n");
}

// The words the panel shows for a requirement that was handed over.
export function dispatchWords(dispatch) {
  if (!dispatch) return null;
  const where = dispatch.title || dispatch.address || "终端";
  if (dispatch.done) return `已完成 · ${where}`;
  if (!dispatch.received) return `已派工 · ${where} · ${ago(dispatch.at)}`;
  return `正在做 · ${where} · ${ago(dispatch.at)}`;
}

// A folder path, shortened for display: the home folder becomes ~.
export function tilde(path, home) {
  const p = String(path ?? "");
  if (home && p.startsWith(home + "/")) return `~${p.slice(home.length)}`;
  return p;
}
