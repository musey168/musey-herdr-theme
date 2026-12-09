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
export const MARK = { pending: "○", in_progress: "◐", completed: "●" };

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

// The thread a terminal runs: the task the terminal was started with, else the newest thread
// in the same folder. Rows come from codex's own thread index.
export function pickThread(rows, { task, cwd } = {}) {
  const live = (rows ?? []).filter((r) => r && r.rollout_path && !r.archived);
  const sameFolder = live.filter((r) => !cwd || r.cwd === cwd);
  const pool = sameFolder.length ? sameFolder : live;
  if (!pool.length) return null;
  const text = String(task ?? "").trim();
  if (text) {
    const head = text.slice(0, 60);
    const exact = pool.find((r) => r.first_user_message === text || r.title === text);
    if (exact) return exact;
    const starts = pool.find((r) => String(r.first_user_message ?? r.title ?? "").startsWith(head));
    if (starts) return starts;
    const holds = pool.find((r) => String(r.first_user_message ?? "").includes(text)
      || String(r.title ?? "").includes(text));
    if (holds) return holds;
  }
  return pool.slice().sort((a, b) => (b.updated_at ?? 0) - (a.updated_at ?? 0))[0];
}

// Two plans that say the same thing.
export function sameSteps(a, b) {
  const one = a ?? [], two = b ?? [];
  if (one.length !== two.length) return false;
  return one.every((s, i) => s.step === two[i].step && s.status === two[i].status);
}

// The message that tells the running agent about the plan the panel now shows.
export function nudgeMessage(steps) {
  const lines = (steps ?? []).map((s, i) => `${i + 1}. ${MARK[s.status] ?? MARK.pending} ${s.step}`);
  return [
    "【待办更新】右栏待办面板把计划改成了下面这版，请用 update_plan 同步后继续。",
    ...lines,
  ].join("\n");
}

// What the panel shows: the agent's plan, or the human's pending edit of it.
// `conflict` means the agent wrote a new plan after the human edited this one.
export function shownPlan(agent, overlay) {
  if (overlay) {
    return {
      steps: overlay.steps ?? [],
      pending: true,
      conflict: Boolean(agent && (agent.seq ?? 0) > (overlay.baseSeq ?? 0)),
    };
  }
  return agent ? { steps: agent.steps ?? [], pending: false, conflict: false } : null;
}

// The plan a human edit asks for: the shown plan with one step changed.
export function editedPlan(steps, index, status) {
  return steps.map((s, i) => (i === index ? { step: s.step, status } : { ...s }));
}
