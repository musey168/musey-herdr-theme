// What a worktree is, in the panel's own words: the list of checkouts, the numbers on
// each row, the dot that says what an agent there is doing, and the shelf of finished ones.
//
// No Herdr imports here, so the tests run this file under plain Node
// (node --test mods/worktrees/).

// The dot each state gets (orca's colours): amber waits for you, green is done,
// red is stuck or failed, grey is idle, blue is at work.
export const DOT = {
  wait: { color: "#e0913a", label: "等你输入" },
  done: { color: "#3fae6a", label: "完成" },
  blocked: { color: "#d9534f", label: "阻塞或失败" },
  idle: { color: "#808080", label: "空闲" },
  working: { color: "#5b8def", label: "干活中" },
};

// How loud each state is: the most urgent one wins when a row has several agents.
const RANK = { wait: 5, blocked: 4, done: 3, working: 2, idle: 1 };

// The core's status word -> the dot we draw. "blocked" is Herdr's word for "an agent
// needs you"; "error" is a terminal that died, which orca draws red.
export function dotFor(status) {
  switch (status) {
    case "blocked": return "wait";
    case "done": return "done";
    case "error":
    case "failed": return "blocked";
    case "working": return "working";
    default: return "idle";
  }
}

// The dot of a whole row: the most urgent state among its agents.
export function worstDot(terminals) {
  let top = "idle";
  for (const t of terminals ?? []) {
    const dot = dotFor(t?.status);
    if (RANK[dot] > RANK[top]) top = dot;
  }
  return top;
}

// How many agents are waiting for the person (orca's "Needs You").
export function needsYou(terminals) {
  return (terminals ?? []).filter((t) => dotFor(t?.status) === "wait").length;
}

// `git worktree list --porcelain`: one block per checkout, blocks separated by a blank line.
// A block starts with "worktree <path>" and may carry "branch refs/heads/x", "detached",
// "bare", "locked" or "prunable". The first block is the main checkout.
export function parseWorktrees(text) {
  const out = [];
  for (const block of String(text ?? "").split(/\n\n+/)) {
    const lines = block.split("\n").filter(Boolean);
    if (!lines.length) continue;
    const path = lines.find((l) => l.startsWith("worktree "))?.slice(9);
    if (!path) continue;
    const branch = lines.find((l) => l.startsWith("branch "))?.slice(7).replace(/^refs\/heads\//, "");
    out.push({
      path,
      branch: branch ?? null,
      detached: lines.includes("detached"),
      locked: lines.some((l) => l === "locked" || l.startsWith("locked ")),
      bare: lines.includes("bare"),
      main: out.length === 0,
    });
  }
  return out;
}

// The branch a checkout is on, in the panel's words.
export const branchOf = (wt) => wt?.branch ?? (wt?.detached ? "(detached)" : "(无分支)");

// `git rev-list --left-right --count HEAD...@{upstream}`: "ahead<TAB>behind".
export function parseCounts(text) {
  const parts = String(text ?? "").trim().split(/\s+/);
  const ahead = Number(parts[0]);
  const behind = Number(parts[1]);
  return { ahead: Number.isFinite(ahead) ? ahead : 0, behind: Number.isFinite(behind) ? behind : 0 };
}

// "↑2 ↓1", or nothing when the branch is level with its remote.
export function aheadBehind({ ahead = 0, behind = 0 } = {}) {
  const parts = [];
  if (ahead > 0) parts.push(`↑${ahead}`);
  if (behind > 0) parts.push(`↓${behind}`);
  return parts.join(" ");
}

// `git status --porcelain`: one line per changed path.
export function parseDirty(text) {
  return String(text ?? "").split("\n").filter((l) => l.trim()).length;
}

// The live list and the shelf of finished ones.
export function splitShelf(items, archived) {
  const done = new Set(archived ?? []);
  const live = [];
  const shelf = [];
  for (const item of items ?? []) (done.has(item.path) ? shelf : live).push(item);
  return { live, shelf };
}

// A folder name that reads like the branch: slashes and odd marks become dashes.
export function slug(text) {
  const name = String(text ?? "").normalize("NFC")
    .replace(/[^\p{L}\p{M}\p{N}._-]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return name || "worktree";
}

// Where a new checkout goes: next to the repo, like `musey new` puts it.
export function defaultPath(home, repo, branch) {
  const base = String(repo ?? "").split("/").pop();
  return `${String(home ?? "").replace(/\/+$/, "")}/Desktop/${base}-wt-${slug(branch)}`;
}

// The branch a deleted checkout's changes are saved to.
export function wipName(branch, at = new Date()) {
  const d = at instanceof Date ? at : new Date(at);
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`
    + `-${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}`;
  return `wip/${slug(branch)}-${stamp}`;
}

// `lsof -nP +D <dir>`: the pids whose working directory is inside it.
export function parseCwdPids(text) {
  const pids = new Set();
  for (const line of String(text ?? "").split("\n")) {
    const parts = line.trim().split(/\s+/);
    if (parts.length < 4) continue;
    if (parts[3] !== "cwd") continue;
    const pid = Number(parts[1]);
    if (Number.isFinite(pid) && pid > 0) pids.add(pid);
  }
  return [...pids];
}

// The terminals of a checkout: the ones whose working directory is inside it.
export function terminalsIn(terminals, path) {
  const root = String(path ?? "").replace(/\/+$/, "");
  if (!root) return [];
  return (terminals ?? []).filter((t) => {
    const cwd = String(t?.cwd ?? "");
    return cwd === root || cwd.startsWith(`${root}/`);
  });
}

// A shell in a checkout is not an agent: it only means someone opened a
// terminal there. The dots and the counts are about agents.
export function isAgent(terminal) {
  const name = String(terminal?.agent ?? "").toLowerCase();
  return name !== "" && !["zsh", "sh", "bash", "fish", "zsh5"].includes(name);
}

// The name a dispatched worker gets: unique among the live ones.
export function workerName(branch, taken = []) {
  const base = `wt-${slug(branch).toLowerCase().replace(/[^a-z0-9-]+/g, "-")}`.slice(0, 24);
  let name = base;
  let i = 1;
  while ((taken ?? []).includes(name)) {
    i += 1;
    name = `${base}-${i}`;
  }
  return name;
}

// A props command's fingerprint: the same command must not run twice.
//
// A copy of this panel opened with props acts once, but the app reloads its
// mods when its files change, and a reloaded copy sees the same props again.
// Without this the panel would create the same worktree every time the app
// reloads, so a command that has already run is remembered and skipped.
export function propSignature(props) {
  // Only the fields a command is made of: the app adds its own (an overlay id,
  // a tab id) and those change from one opening to the next.
  const keys = ["action", "path", "branch", "template", "task", "keepWip"];
  const entries = keys.filter((k) => props?.[k] !== undefined).map((k) => [k, props[k]]);
  return JSON.stringify(entries);
}

export function propDone(state, signature) {
  return (state?.done ?? []).includes(signature);
}

export function markPropDone(state, signature, cap = 50) {
  const done = (state?.done ?? []).filter((s) => s !== signature);
  state.done = [...done, signature].slice(-cap);
  return state;
}
