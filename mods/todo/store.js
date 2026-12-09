// Where the panel reads the agent's plan from, and where it keeps the human's edit of it.
//
// The plan lives in the agent's own session log (codex writes it under ~/.codex/sessions as a
// tool call), so the panel reads it from there. The human's edit has no home in that log, so the
// panel keeps it next to the app's other mod data and tells the agent about it.
import { exec, hc, home, appHome, readTextFile, writeTextFile } from "herdr";
import { planFromLog, piTodosFromLog, piDirName, piSessionName, piFirstUser, parseLedger, parseTodo, LEDGER_FILE, TODO_FILE } from "./model.js";

export const dataDir = () => `${appHome()}/data/todo`;
export const overlayPath = (address) => `${dataDir()}/${address}.json`;

const PATH_PREFIX = 'PATH="$HOME/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin"; export PATH';

async function sh(script, args = [], timeout = 20000) {
  const r = await exec("sh", ["-c", `${PATH_PREFIX}\n${script}`, "todo", ...args], { timeout });
  return r;
}

// The size and mtime of a file, so the panel can skip re-reading a log that did not change.
const STAT = `f="$1"
[ -f "$f" ] || exit 3
stat -f "%m %z" "$f"`;

// The update_plan records of a session log: how many it holds, and the last few of them (the
// last one may be a half written record, so the reader takes the newest one it can parse).
const PLAN = `f="$1"
[ -f "$f" ] || exit 3
printf '%s\n' "$(grep -acE '"name"[[:space:]]*:[[:space:]]*"update_plan"' "$f")"
grep -aE '"name"[[:space:]]*:[[:space:]]*"update_plan"' "$f" | tail -n 5`;

// codex keeps its thread index in a versioned sqlite file next to the logs; the newest one that
// answers wins. Subagent threads are left out: they share the folder of the agent that spawned
// them and would pass for it.
const THREADS = `for f in $(ls -t "$1"/state_*.sqlite 2>/dev/null); do
  out=$(/usr/bin/sqlite3 -json "file:$f?mode=ro" "$2" 2>/dev/null) || continue
  if [ -n "$out" ] && [ "$out" != "[]" ]; then printf '%s' "$out"; exit 0; fi
done
exit 4`;

const THREAD_SQL = `select id, rollout_path, cwd, title, first_user_message, updated_at
from threads
where archived = 0 and source not like '{"subagent%'
order by updated_at desc
limit 300`;

// What a terminal runs: its folder, the task it was started with, its title, its program.
// A terminal runs codex or pi; both write their plan into a session log, in their own folder.
export async function terminalInfo(address) {
  const r = await hc(["get", address, "--json"]);
  if (r.code !== 0) return null;
  let info;
  try { info = JSON.parse(r.stdout); } catch { return null; }
  const argv = info?.foreground?.argv ?? info?.argv ?? [];
  const at = argv.findIndex((a) => /(^|\/)(codex|pi)$/.test(String(a)));
  const agent = at < 0 ? null : /pi$/.test(String(argv[at])) ? "pi" : "codex";
  // The prompt is the last argument that is not a flag. A short one is not a prompt: it is more
  // likely the value of a flag, and a wrong task sends the panel to the wrong session.
  const rest = (at >= 0 ? argv.slice(at + 1) : [])
    .map(String)
    .filter((a) => !a.startsWith("-") && a.length >= 12);
  return {
    address,
    agent,
    isCodex: agent === "codex",
    cwd: info?.foreground?.cwd ?? info?.cwd ?? "",
    task: rest.pop() ?? "",
    title: info?.title ?? "",
    pid: info?.foreground?.pid ?? null,
  };
}

// The session the terminal's program runs: codex keeps its session log open, so the file it
// holds names the session exactly. The screen only shows the session id while the footer is
// visible, so this is the first thing to ask and the screen is the fallback.
const OPEN_SESSION = `lsof -p "$1" 2>/dev/null | grep -oE '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.jsonl' | head -n 1`;

export async function openSessionId(pid) {
  if (!pid) return null;
  const r = await sh(OPEN_SESSION, [String(pid)], 8000);
  if (r.code !== 0) return null;
  const found = String(r.stdout).match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/);
  return found ? found[0] : null;
}

// The session ids on the terminal's screen: the codex status line prints the id of the session
// it runs, and that id is the name of the session log. It is the one way to tell which session
// a terminal really runs, when several of them work in the same folder.
export async function screenSessionIds(address) {
  const r = await hc(["read", address]);
  if (r.code !== 0) return [];
  const ids = String(r.stdout ?? "").match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g);
  return [...new Set(ids ?? [])];
}

// The threads codex knows about.
export async function threadRows() {
  const r = await sh(THREADS, [`${home()}/.codex`, THREAD_SQL]);
  if (r.code !== 0) return [];
  try {
    const rows = JSON.parse(r.stdout);
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

// ---- pi sessions ----
// pi keeps one jsonl per session under ~/.pi/agent/sessions/<cwd with / turned into ->/,
// named <time>_<uuid>.jsonl. The terminal's task is the session's first message, so it names
// the session exactly; the newest log of the folder is the fallback when there is no task.

const PI_LIST = `d="$1"
[ -d "$d" ] || exit 0
for f in "$d"/*.jsonl; do
  [ -f "$f" ] || continue
  stat -f '%m %N' "$f"
done | sort -rn | head -n 20`;

const PI_MATCH = `d="$1"; t="$2"
[ -d "$d" ] || exit 0
[ -n "$t" ] || exit 0
for f in "$d"/*.jsonl; do
  [ -f "$f" ] || continue
  head -c 200000 "$f" | grep -qF -- "$t" && printf '%s\\n' "$f"
done | head -n 5`;

// The head names the session, the tail holds the todo list; a log grows to megabytes.
const PI_READ = `f="$1"
[ -f "$f" ] || exit 3
head -c 400000 "$f"
printf '\\n'
tail -c 2000000 "$f"`;

// The session logs of one working folder, newest first: { path, at }.
export async function piSessionLogs(cwd) {
  const r = await sh(PI_LIST, [`${home()}/.pi/agent/sessions/${piDirName(cwd)}`]);
  const out = [];
  for (const line of r.stdout.split("\n")) {
    const at = line.indexOf(" ");
    if (at < 0) continue;
    const path = line.slice(at + 1).trim();
    if (path) out.push({ path, at: Number(line.slice(0, at)) || 0 });
  }
  return out;
}

// The session log of the terminal: the one whose first message is the terminal's task, else
// the newest one in the folder. Null when the folder holds none.
export async function piSessionFor(cwd, task) {
  const dir = `${home()}/.pi/agent/sessions/${piDirName(cwd)}`;
  // The task is JSON-escaped inside the log, so only the longest run without a quote or a
  // backslash can be looked for as it stands.
  const head = String(task ?? "").split("\n")[0].split(/["\\]/)[0].slice(0, 60).trim();
  if (head.length >= 8) {
    const r = await sh(PI_MATCH, [dir, head]);
    const found = r.stdout.split("\n").map((s) => s.trim()).filter(Boolean);
    if (found.length) return found[found.length - 1];
  }
  const logs = await piSessionLogs(cwd);
  return logs[0]?.path ?? null;
}

// What a pi session log says: its todo list, the name it was given, the first thing said.
export async function readPiSession(path) {
  const r = await sh(PI_READ, [path]);
  if (r.code !== 0) return null;
  return {
    todos: piTodosFromLog(r.stdout),
    name: piSessionName(r.stdout),
    firstUser: piFirstUser(r.stdout),
  };
}

// The stamp of a session log, or null when it is gone.
export async function logStamp(path) {
  const r = await sh(STAT, [path]);
  if (r.code !== 0) return null;
  return r.stdout.trim();
}

// The folder that holds the ledger: the terminal's own folder, or the folder above it
// that has docs/需求台账.md. The known project folder is the fallback.
const ROOT = `d="$1"
while :; do
  [ -f "$d/$2" ] && { printf '%s' "$d"; exit 0; }
  [ "$d" = "/" ] && exit 4
  d=$(dirname "$d")
done`;

// The size and mtime of both ledger files, so the panel can skip re-reading them.
const LEDGER_STAMP = `for f in "$1" "$2"; do
  [ -f "$f" ] || { printf 'none '; continue; }
  stat -f "%m %z" "$f" | tr -d '\n'
  printf ' '
done`;

const READ = `f="$1"
[ -f "$f" ] || exit 3
cat "$f"`;

export async function ledgerRoot(cwd) {
  const start = String(cwd ?? "").trim();
  if (start) {
    const r = await sh(ROOT, [start, LEDGER_FILE]);
    if (r.code === 0 && r.stdout.trim()) return r.stdout.trim();
  }
  const r = await sh(ROOT, [`${home()}/Desktop/musey-herdr-theme`, LEDGER_FILE]);
  return r.code === 0 ? r.stdout.trim() : null;
}

export async function ledgerStamp(root) {
  if (!root) return null;
  const r = await sh(LEDGER_STAMP, [`${root}/${LEDGER_FILE}`, `${root}/${TODO_FILE}`]);
  return r.code === 0 ? r.stdout.trim() : null;
}

// The project's open work, read from the two ledger files. Every item knows the file and
// the line it came from, so the panel can point at the original text.
export async function readLedger(root) {
  if (!root) return { root: null, items: [] };
  const [ledger, todo] = await Promise.all([
    sh(READ, [`${root}/${LEDGER_FILE}`]),
    sh(READ, [`${root}/${TODO_FILE}`]),
  ]);
  const items = [];
  const add = (list, file) => {
    for (const item of list) items.push({ ...item, file, path: `${root}/${file}` });
  };
  if (ledger.code === 0) add(parseLedger(ledger.stdout), LEDGER_FILE);
  if (todo.code === 0) add(parseTodo(todo.stdout), TODO_FILE);
  return { root, items };
}

// The plan in a session log: { steps, explanation, seq } or null when it holds none.
export async function readPlan(path) {
  const r = await sh(PLAN, [path]);
  if (r.code !== 0) return null;
  const lines = r.stdout.split("\n");
  const count = Number(lines[0]) || 0;
  const plan = planFromLog(lines.slice(1).join("\n"));
  if (!plan) return null;
  plan.seq = count;
  return plan;
}

// The human's edit of the plan, or null when there is none.
export async function readOverlay(address) {
  const text = await readTextFile(overlayPath(address)).catch(() => null);
  if (!text) return null;
  try {
    const overlay = JSON.parse(text);
    return Array.isArray(overlay?.steps) ? overlay : null;
  } catch {
    return null;
  }
}

// Keeps the human's edit. The write is compare-and-set, so a second writer does not lose work.
export async function writeOverlay(address, overlay) {
  await sh('mkdir -p "$1"', [dataDir()]);
  const path = overlayPath(address);
  const text = `${JSON.stringify(overlay, null, 2)}\n`;
  const current = await readTextFile(path).catch(() => null);
  try {
    await writeTextFile(path, text, current);
  } catch {
    await writeTextFile(path, text, await readTextFile(path).catch(() => null));
  }
}

// Tells the running agent about the plan the panel now shows.
export async function send(address, text) {
  const r = await hc(["send", address, text]);
  if (r.code === 0) return { ok: true };
  const error = (r.stderr || r.stdout || `hc send exited ${r.code}`).trim();
  return { ok: false, error: error.split("\n").pop() };
}
