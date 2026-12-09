// The plan an agent writes for itself, and what the panel shows of it.
//
// No Herdr imports here, so the tests run this file under plain Node.
//
// Codex records a plan as a tool call in its session log: the record's payload.name is
// "update_plan" and payload.arguments is a JSON string. The plan is written whole every time,
// so the last record is the plan. Its shape has drifted across versions (the list is sometimes
// an array, sometimes wrapped in an object; the step text sits under different keys), so every
// field is read with fallbacks and a broken record is skipped instead of throwing.

export const STATUSES = ["pending", "in_progress", "completed"];

const TEXT_KEYS = ["step", "content", "description", "label", "title", "text"];

// The glyph each status gets in the panel.
export const MARK = { pending: "○", in_progress: "◐", completed: "✓" };

// Codex writes in_progress in the session log but inProgress in its app-server protocol.
export function normalizeStatus(value) {
  const s = String(value ?? "").toLowerCase();
  if (s === "in_progress" || s === "inprogress" || s === "active" || s === "started") return "in_progress";
  if (s === "completed" || s === "complete" || s === "done") return "completed";
  return "pending";
}

// The plan an agent passed to update_plan: the arguments string (or an object already parsed).
// Returns { steps: [{ step, status }], explanation } or null when there is no plan in it.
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
    steps.push({ step: text, status: normalizeStatus(item.status) });
  }
  return { steps, explanation: typeof raw.explanation === "string" ? raw.explanation : "" };
}

// ---- pi sessions ----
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

// The statuses pi's todo tool uses. "deleted" is a tombstone: the task is gone from the list.
// A task it just created has no status yet, and that means pending.
export function piStatus(value) {
  const s = String(value ?? "").toLowerCase();
  if (!s || s === "pending") return "pending";
  if (s === "in_progress" || s === "inprogress") return "in_progress";
  if (s === "completed" || s === "done") return "completed";
  return null;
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
  const tasks = snapshot ?? replayTodos(calls);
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

// The list the todo calls of a log leave behind, for a log with no state snapshot. pi numbers
// the tasks it creates from 1, and update/delete name a task by that number.
function replayTodos(calls) {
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

// The first thing the person said to the session: it is what names the session, the same
// way a terminal's task names it. Empty when the log holds no user message yet.
export function piFirstUser(text) {
  for (const line of String(text ?? "").split("\n")) {
    if (!line.includes('"user"')) continue;
    let record;
    try { record = JSON.parse(line); } catch { continue; }
    const message = record?.message;
    if (message?.role !== "user") continue;
    const content = message.content;
    const said = typeof content === "string" ? content
      : (Array.isArray(content) ? content.filter((c) => c?.type === "text").map((c) => c.text).join(" ") : "");
    if (String(said).trim()) return String(said).trim();
  }
  return "";
}

// The name pi gave the session, when it gave it one (the person can rename it).
export function piSessionName(text) {
  let name = "";
  for (const line of String(text ?? "").split("\n")) {
    if (!line.includes('"session_info"')) continue;
    let record;
    try { record = JSON.parse(line); } catch { continue; }
    if (record?.type === "session_info" && String(record.name ?? "").trim()) name = String(record.name).trim();
  }
  return name;
}

// The session a terminal runs, out of the sessions of its folder. The task the terminal was
// started with is the session's first message, so it names the session exactly; with no task
// the newest session of the folder is the one. The match itself happens in the shell (store.js),
// because a log grows to megabytes and only its head is needed to tell who it is.

// The plan of a session log: the last update_plan record wins. `seq` counts every update_plan
// record the log holds, so a caller can tell that the agent wrote a new plan after it last looked.
export function planFromLog(text) {
  let steps = null, explanation = "", seq = 0;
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
  }
  return steps ? { steps, explanation, seq } : null;
}

// The thread a terminal runs: the session its program has open, else the session id on its
// screen, else the task the terminal was started with. Rows come from codex's own thread index.
// When none of the three names the session, there is no match: the panel does not guess, because
// a wrong match would show another session's todo.
export function pickThread(rows, { task, cwd, ids, sessionId } = {}) {
  const live = (rows ?? []).filter((r) => r && r.rollout_path && !r.archived);
  const sameFolder = live.filter((r) => !cwd || r.cwd === cwd);
  const pool = sameFolder.length ? sameFolder : live;
  if (!pool.length) return null;
  if (sessionId) {
    const open = live.find((r) => r.id === sessionId);
    if (open) return { ...open, matched: "exact" };
  }
  const shown = new Set(ids ?? []);
  if (shown.size) {
    const byId = pool.filter((r) => shown.has(r.id));
    if (byId.length) {
      const newest = byId.slice().sort((a, b) => (b.updated_at ?? 0) - (a.updated_at ?? 0))[0];
      return { ...newest, matched: "exact" };
    }
  }
  const text = String(task ?? "").trim();
  if (text) {
    const head = text.slice(0, 60);
    const exact = pool.find((r) => r.first_user_message === text || r.title === text);
    if (exact) return { ...exact, matched: "exact" };
    const starts = pool.find((r) => String(r.first_user_message ?? r.title ?? "").startsWith(head));
    if (starts) return { ...starts, matched: "exact" };
    const holds = pool.find((r) => String(r.first_user_message ?? "").includes(text)
      || String(r.title ?? "").includes(text));
    if (holds) return { ...holds, matched: "exact" };
  }
  return null;
}

// Two plans that say the same thing.
export function sameSteps(a, b) {
  const one = a ?? [], two = b ?? [];
  if (one.length !== two.length) return false;
  return one.every((s, i) => s.step === two[i].step && s.status === two[i].status);
}

// A step the human added: the panel marks it, and the nudge tells the agent to keep it.
export function userStep(text) {
  return { step: text, status: "pending", origin: "user" };
}

// A finished step is the plan's audit trail: it cannot be deleted (thinkrail does the same).
export function canRemove(step) {
  return step?.status !== "completed";
}

// The panel's header: 待办 3/7 · 会话标题
export function headerParts(done, total, title) {
  return {
    label: "待办",
    count: `${done}/${total}`,
    title: String(title ?? "").trim() || "未识别的会话",
  };
}

// The message that tells the running agent about the plan the panel now shows. `tool` is the
// call the agent writes the plan back with: update_plan for codex, todo for pi.
export function nudgeMessage(steps, tool = "update_plan") {
  const list = steps ?? [];
  const lines = list.map((s, i) =>
    `${i + 1}. ${MARK[s.status] ?? MARK.pending} ${s.step}${s.origin === "user" ? "（你加的）" : ""}`);
  const keep = list.filter((s) => s?.origin === "user").map((s) => s.step);
  return [
    `【待办更新】右栏待办面板把计划改成了下面这版，请用 ${tool} 同步后继续。`,
    ...lines,
    ...(keep.length
      ? ["下面这几条是人加的，重新规划时必须保留，不要删：", ...keep.map((s) => `- ${s}`)]
      : []),
  ].join("\n");
}

// The steps the human added, by their wording.
function userTexts(steps) {
  return (steps ?? []).filter((s) => s?.origin === "user").map((s) => s.step);
}

// The agent's plan with the human's marks on it: a step the human added keeps its mark.
export function withOrigins(agentSteps, overlaySteps) {
  const marked = new Set(userTexts(overlaySteps));
  return (agentSteps ?? []).map((s) => (marked.has(s.step) ? { ...s, origin: "user" } : { ...s }));
}

// The agent's plan plus the steps it left out that the human had added: the human's steps stay
// visible until the agent writes them back.
export function mergeUserSteps(agentSteps, overlaySteps) {
  const steps = (agentSteps ?? []).map((s) => ({ ...s }));
  const texts = new Set(steps.map((s) => s.step));
  for (const s of overlaySteps ?? []) {
    if (s?.origin !== "user" || texts.has(s.step)) continue;
    texts.add(s.step);
    steps.push({ ...s });
  }
  return steps;
}

// What the panel shows: the agent's plan, or the human's pending edit of it.
// `conflict` means the agent wrote a new plan after the human edited this one. Then the agent's
// plan is the fresher truth, so the panel shows it and says the edit is not synced yet.
export function shownPlan(agent, overlay) {
  const agentSteps = agent?.steps ?? [];
  if (!overlay) {
    return agent ? { steps: agentSteps, pending: false, conflict: false } : null;
  }
  const moved = (agent?.seq ?? 0) > (overlay.baseSeq ?? 0);
  // The agent has caught up with the human's edit: the human's copy is only kept for the marks
// (which step is the human's own).
  if (overlay.settled) {
    return {
      steps: moved ? withOrigins(agentSteps, overlay.steps) : overlay.steps,
      pending: false,
      conflict: false,
    };
  }
  if (moved && !sameSteps(agentSteps, overlay.steps)) {
    return { steps: mergeUserSteps(agentSteps, overlay.steps), pending: false, conflict: true };
  }
  return { steps: overlay.steps ?? [], pending: true, conflict: false };
}

// The plan a human edit asks for: the shown plan with one step changed.
export function editedPlan(steps, index, status) {
  return steps.map((s, i) => (i === index ? { ...s, status } : { ...s }));
}

// The plan a human edit asks for: the shown plan with one step reworded.
export function editedText(steps, index, text) {
  return steps.map((s, i) => (i === index ? { ...s, step: text } : { ...s }));
}

// The project's own account of what is not done yet: docs/需求台账.md (a table of
// requirements with a status) and docs/TODO.md (a checklist).
//
// These files are the source of truth. The panel only reads them: the human edits the
// files, the panel shows the result. Nothing here writes back.

export const LEDGER_FILE = "docs/需求台账.md";
export const TODO_FILE = "docs/TODO.md";

// A status word that means the work is not finished. The ledger's wording drifted over
// time ("进行中", "待做", "**重做**（见 E12）", "已定，进行中"), so a status counts as open
// when it mentions one of these.
const OPEN_STATUS = [
  "进行中", "待派工", "待你确认", "待确认", "待做",
  "部分完成", "重做", "调研中", "待补全",
];

// Is this status "not done yet"?
export function isOpenStatus(status) {
  const s = String(status ?? "").replace(/\*\*/g, "");
  return OPEN_STATUS.some((word) => s.includes(word));
}

// Markdown emphasis off, whitespace squeezed: the panel shows plain text.
function plain(text) {
  return String(text ?? "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
}

// The cells of a table row, or null when the line is not a table row.
function cells(line) {
  const t = String(line ?? "").trim();
  if (!t.startsWith("|") || !t.endsWith("|")) return null;
  return t.slice(1, -1).split("|").map((c) => c.trim());
}

// The open requirements of docs/需求台账.md: the rows whose status says the work is not
// finished. Every item knows the section it lives in and the line it came from.
export function parseLedger(text) {
  const items = [];
  let section = "";
  String(text ?? "").split("\n").forEach((line, i) => {
    const head = /^#{1,6}\s+(.*)$/.exec(line.trim());
    if (head) { section = plain(head[1]); return; }
    const row = cells(line);
    if (!row || row.length < 3) return;
    const [id, title, status] = row;
    // The header row ("# | 需求 | 状态") and the rule row ("--- | ---") are not items.
    if (!id || id === "#" || id.startsWith("-")) return;
    if (!isOpenStatus(status)) return;
    items.push({
      id,
      section,
      title: plain(title),
      status: plain(status),
      note: plain(row.slice(3).join(" ")),
      line: i + 1,
    });
  });
  return items;
}

// The unchecked items of docs/TODO.md. A wrapped item continues on the next line.
export function parseTodo(text) {
  const items = [];
  let section = "";
  let current = null;
  String(text ?? "").split("\n").forEach((line, i) => {
    const head = /^#{1,6}\s+(.*)$/.exec(line.trim());
    if (head) { section = plain(head[1]); current = null; return; }
    const box = /^\s*-\s+\[( |)\]\s+(.*)$/.exec(line);
    if (box) {
      if (box[1] !== " ") { current = null; return; }   // already done
      current = {
        id: "",
        section,
        title: plain(box[2]),
        status: isOpenStatus(section) ? plain(section) : "待做",
        note: "",
        line: i + 1,
      };
      items.push(current);
      return;
    }
    // A continuation line: it belongs to the item above it.
    if (current && line.trim() && /^\s+\S/.test(line)) {
      current.title = plain(`${current.title} ${line.trim()}`);
      return;
    }
    current = null;
  });
  return items;
}

// The ledger items grouped by the section they come from, so the panel can show the
// section as a heading instead of repeating it on every row.
export function groupLedger(items) {
  const groups = [];
  const index = new Map();
  for (const item of items ?? []) {
    const key = `${item.file ?? ""} ${item.section ?? ""}`;
    let group = index.get(key);
    if (!group) {
      group = { key, file: item.file ?? "", section: item.section ?? "", items: [] };
      index.set(key, group);
      groups.push(group);
    }
    group.items.push(item);
  }
  return groups;
}
