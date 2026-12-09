// Where the panel reads the agent's plan from, and where it keeps the human's edit of it.
//
// The plan lives in the agent's own session log (codex writes it under ~/.codex/sessions as a
// tool call), so the panel reads it from there. The human's edit has no home in that log, so the
// panel keeps it next to the app's other mod data and tells the agent about it.
import { exec, hc, home, appHome, readTextFile, writeTextFile } from "herdr";
import { planFromLog } from "./model.js";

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

// What a terminal runs: its folder, the task it was started with, its title.
export async function terminalInfo(address) {
  const r = await hc(["get", address, "--json"]);
  if (r.code !== 0) return null;
  let info;
  try { info = JSON.parse(r.stdout); } catch { return null; }
  const argv = info?.foreground?.argv ?? info?.argv ?? [];
  const at = argv.findIndex((a) => /(^|\/)codex$/.test(String(a)));
  return {
    address,
    cwd: info?.foreground?.cwd ?? info?.cwd ?? "",
    task: at >= 0 && argv[at + 1] ? String(argv[at + 1]) : "",
    title: info?.title ?? "",
  };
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

// The stamp of a session log, or null when it is gone.
export async function logStamp(path) {
  const r = await sh(STAT, [path]);
  if (r.code !== 0) return null;
  return r.stdout.trim();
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

// Drops the human's edit, once the agent has caught up with it.
export async function removeOverlay(address) {
  await sh('rm -f -- "$1"', [overlayPath(address)]);
}

// Tells the running agent about the plan the panel now shows.
export async function send(address, text) {
  const r = await hc(["send", address, text]);
  if (r.code === 0) return { ok: true };
  const error = (r.stderr || r.stdout || `hc send exited ${r.code}`).trim();
  return { ok: false, error: error.split("\n").pop() };
}
