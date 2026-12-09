// Reading an agent's session log: the plan codex writes for itself, the todo list pi keeps,
// and where pi puts the log of one working folder.
//
// This file is the single source for that parsing. Two panels read it — 待办 (mods/todo)
// shows the plan, 项目 (mods/projects) moves a requirement on when the plan advances — and
// a change to the log format must land in one place. Herdr forbids one mod importing
// another, so install.sh copies this file into each mod as ./agent-log.js. It is a build
// output there: edit this file, never the copies.
//
// Pure functions only: no Herdr, no file system, no UI. The tests run it under plain Node.

// ---- codex: update_plan ----

// Codex records a plan as a tool call in its session log: the record's payload.name is
// "update_plan" and payload.arguments is a JSON string. The plan is written whole every
// time, so the last record is the plan. Its shape has drifted across versions (the list is
// sometimes an array, sometimes wrapped in an object; the step text sits under different
// keys), so every field is read with fallbacks and a broken record is skipped.

export const TEXT_KEYS = ["step", "content", "description", "label", "title", "text"];

// Codex writes in_progress in the session log but inProgress in its app-server protocol.
export function planStepStatus(value) {
  const s = String(value ?? "").toLowerCase();
  if (s === "in_progress" || s === "inprogress" || s === "active" || s === "started") return "in_progress";
  if (s === "completed" || s === "complete" || s === "done") return "completed";
  return "pending";
}

// The plan an agent passed to update_plan: the arguments string (or an object already
// parsed). Returns { steps: [{ step, status }], explanation } or null when there is no plan.
export function parsePlan(args) {
  let raw = args;
  if (typeof raw === "string") {
    try { raw = JSON.parse(raw); } catch { return null; }
  }
  if (!raw || typeof raw !== "object") return null;
  const plan = raw.plan;
  const list = Array.isArray(plan) ? plan
    : Array.isArray(plan?.item) ? plan.item
    : Array.isArray(plan?.items) ? plan.items
    : null;
  if (!list) return null;
  const steps = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    let text = "";
    for (const key of TEXT_KEYS) {
      const value = item[key];
      if (typeof value === "string" && value.trim()) { text = value.trim(); break; }
    }
    if (!text) continue;
    steps.push({ step: text, status: planStepStatus(item.status) });
  }
  return { steps, explanation: typeof raw.explanation === "string" ? raw.explanation : "" };
}

// The plan a session log holds: the last update_plan record wins, with the moment it was
// written and the number of records seen (a caller uses that to tell the plan was rewritten).
export function planFromLog(text) {
  let steps = null, explanation = "", at = "", seq = 0;
  for (const line of String(text ?? "").split("\n")) {
    if (!line.includes("update_plan")) continue;
    let record;
    try { record = JSON.parse(line); } catch { continue; }
    const payload = record?.payload;
    if (payload?.name !== "update_plan") continue;
    seq += 1;
    const plan = parsePlan(payload.arguments);
    if (!plan) continue;
    steps = plan.steps;
    explanation = plan.explanation;
    at = String(record?.timestamp ?? "");
  }
  return steps ? { steps, explanation, at, seq } : null;
}

// ---- pi: the todo tool ----
//
// pi writes one jsonl per session under ~/.pi/agent/sessions/<cwd with / turned into ->/.
// Its todo tool lands in the log twice: the call itself (message.content[] with
// type "toolCall", name "todo", arguments.action create|update|delete|clear) and, after it
// ran, a custom entry of type "rpiv-todo-state" whose data.tasks is the whole list. The
// custom entry is the state, so the last one wins; a log that holds none (an older pi, or a
// call made through codemode) is replayed from the calls.

// The folder pi keeps the sessions of one working folder in.
export function piDirName(cwd) {
  return `-${String(cwd ?? "").replace(/\//g, "-")}--`;
}

// The statuses pi's todo tool uses. "deleted" is a tombstone: the task is gone from the
// list. A task it just created has no status yet, and that means pending.
export function piStatus(value) {
  const s = String(value ?? "").toLowerCase();
  if (!s || s === "pending") return "pending";
  if (s === "in_progress" || s === "inprogress") return "in_progress";
  if (s === "completed" || s === "done") return "completed";
  return null;
}

// The list the todo calls of a log leave behind, for a log with no state snapshot. pi
// numbers the tasks it creates from 1, and update/delete name a task by that number.
export function replayPiTodos(calls) {
  let tasks = null;
  for (const args of calls) {
    const action = String(args?.action ?? "");
    if (action === "create") {
      const list = Array.isArray(args.tasks) ? args.tasks : args.subject ? [args] : [];
      tasks = tasks ?? [];
      for (const task of list) tasks.push({ ...task, id: task.id ?? tasks.length + 1 });
    } else if (action === "update") {
      const at = (tasks ?? []).findIndex((t) => String(t.id) === String(args.id));
      if (at < 0) continue;
      tasks[at] = { ...tasks[at], ...args };
    } else if (action === "delete") {
      tasks = (tasks ?? []).filter((t) => String(t.id) !== String(args.id));
    } else if (action === "clear") {
      tasks = [];
    }
  }
  return tasks;
}

// The todo list a pi session log holds: { steps, at, seq } or null when it holds none.
// A broken line is skipped, never thrown: one half-written record must not hide the list.
export function piTodosFromLog(text) {
  let snapshot = null, at = "", seq = 0;
  const calls = [];
  for (const line of String(text ?? "").split("\n")) {
    if (!line.includes("rpiv-todo-state") && !line.includes('"todo"')) continue;
    let record;
    try { record = JSON.parse(line); } catch { continue; }
    if (record?.type === "custom" && record.customType === "rpiv-todo-state") {
      if (Array.isArray(record.data?.tasks)) { snapshot = record.data.tasks; at = String(record.timestamp ?? at); }
      continue;
    }
    const content = record?.message?.content;
    if (!Array.isArray(content)) continue;
    for (const part of content) {
      if (part?.type !== "toolCall" || part?.name !== "todo") continue;
      calls.push(part.arguments ?? {});
      at = String(record.timestamp ?? at);
    }
  }
  seq = calls.length + (snapshot ? 1 : 0);
  const tasks = snapshot ?? replayPiTodos(calls);
  if (!tasks) return null;
  const steps = [];
  for (const task of tasks) {
    const status = piStatus(task?.status);
    const step = String(task?.subject ?? "").trim();
    if (!status || !step) continue;
    steps.push({ step, status });
  }
  return steps.length ? { steps, at, seq } : null;
}

// The plan of a session log, whichever agent wrote it: codex's update_plan or pi's todo.
// The fresher of the two wins, by the moment its record was written.
export function planFromAnyLog(text) {
  const pi = piTodosFromLog(text);
  const codex = planFromLog(text);
  if (!pi && !codex) return null;
  if (!codex) return pi;
  if (!pi) return codex;
  return String(pi.at ?? "") >= String(codex.at ?? "") ? pi : codex;
}

// What the plan says about the work: still going, or every step done.
export function planState(plan) {
  const steps = plan?.steps ?? [];
  if (!steps.length) return null;
  return steps.every((s) => s.status === "completed") ? "review" : "in_progress";
}

// How far the plan got, in numbers.
export function planProgress(plan) {
  const steps = plan?.steps ?? [];
  return { done: steps.filter((s) => s.status === "completed").length, total: steps.length };
}
