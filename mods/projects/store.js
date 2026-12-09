// Where the projects live: one JSON file per project under the app's data folder.
//
// ~/.config/herdr-app/data/projects/<id>.json holds the project and its requirement list.
// One file per project (instead of one big file) so a broken or half-written file only
// ever costs one project, and so a person can read or edit the list outside the panel.
//
// The second half of the file is the agent side: which terminal a requirement was handed
// to, how the text got there, and what the agent wrote back into its session log. It
// talks to the same tools the 待办 panel uses (hc get / hc send, and codex's own session
// log under ~/.codex/sessions). Herdr keeps every mod in its own folder, so the code the
// 待办 panel has cannot be imported here; what the requirement list needs is written out
// again, thin.
import { exec, hc, appHome, readTextFile, writeTextFile } from "herdr";
import { makeProject, parseProject, planFromAnyLog, piDirName } from "./model.js";

export const dataDir = () => `${appHome()}/data/projects`;
export const projectPath = (id) => `${dataDir()}/${id}.json`;
const lastPath = () => `${dataDir()}/last.json`;

const PATH_PREFIX = 'PATH="$HOME/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin"; export PATH';

async function sh(script, args = [], timeout = 20000) {
  return await exec("sh", ["-c", `${PATH_PREFIX}\n${script}`, "projects", ...args], { timeout });
}

// Runs hc (herdr-core) with the user's own PATH, so it is the same hc the person uses.
async function hcRun(args, timeout = 20000) {
  return await exec("sh", ["-c", `${PATH_PREFIX}\nexec hc "$@"`, "projects", ...args], { timeout });
}

// The project files in the folder. A missing folder is an empty list, not an error.
const LIST = `d="$1"
[ -d "$d" ] || exit 0
for f in "$d"/*.json; do
  [ -f "$f" ] || continue
  printf '%s\n' "$f"
done`;

// Makes sure the folder is there, so the panel can watch it from the start.
export async function ensureDir() {
  await sh('mkdir -p "$1"', [dataDir()]);
}

// One project, read from its file. Null when it is gone or unreadable.
export async function readProject(id) {
  const text = await readTextFile(projectPath(id)).catch(() => null);
  if (!text) return null;
  return parseProject(text);
}

// Every project, newest opened first. Archived projects are left out: they keep their
// requirements, they are just hidden.
export async function listProjects() {
  const r = await sh(LIST, [dataDir()]);
  const out = [];
  for (const file of r.stdout.split("\n")) {
    const name = file.trim();
    if (!name) continue;
    const id = name.split("/").pop().replace(/\.json$/, "");
    const project = await readProject(id);
    if (project && !project.archivedAt) out.push(project);
  }
  out.sort((a, b) => String(b.lastOpenedAt ?? "").localeCompare(String(a.lastOpenedAt ?? ""))
    || a.name.localeCompare(b.name, "zh"));
  return out;
}

// The projects that were archived.
export async function listArchived() {
  const r = await sh(LIST, [dataDir()]);
  const out = [];
  for (const file of r.stdout.split("\n")) {
    const name = file.trim();
    if (!name) continue;
    const id = name.split("/").pop().replace(/\.json$/, "");
    const project = await readProject(id);
    if (project?.archivedAt) out.push(project);
  }
  out.sort((a, b) => String(b.archivedAt ?? "").localeCompare(String(a.archivedAt ?? "")));
  return out;
}

// Writes the project back. The write only goes through when the file still holds what we
// read, so a second writer cannot lose work; if it changed meanwhile we write once more.
export async function writeProject(project) {
  await sh('mkdir -p "$1"', [dataDir()]);
  const path = projectPath(project.id);
  const text = `${JSON.stringify(project, null, 2)}\n`;
  const current = await readTextFile(path).catch(() => null);
  try {
    await writeTextFile(path, text, current);
  } catch {
    await writeTextFile(path, text, await readTextFile(path).catch(() => null));
  }
}

// A new project with an empty requirement list.
export async function createProject({ name, path, description, color }) {
  const project = makeProject({ name, path, description, color });
  await writeProject(project);
  return project;
}

// Removes the project and its requirement list. Only used when the person really means
// it: the panel archives first and only offers this in the archive view.
export async function deleteProject(id) {
  await sh('rm -f -- "$1"', [projectPath(id)]);
}

// The project the panel showed last, so it comes back to the same place.
export async function readLast() {
  const text = await readTextFile(lastPath()).catch(() => null);
  if (!text) return null;
  try {
    const id = String(JSON.parse(text)?.id ?? "");
    return id || null;
  } catch {
    return null;
  }
}

export async function writeLast(id) {
  await sh('mkdir -p "$1"', [dataDir()]);
  await writeTextFile(lastPath(), `${JSON.stringify({ id })}\n`, await readTextFile(lastPath()).catch(() => null));
}

// ---- The agent side ----

// What a terminal runs: its folder, its title, its program, and the pid of the program.
// codex and pi both write the agent's plan into a session log of their own.
export async function terminalInfo(address) {
  const r = await hc(["get", address, "--json"]);
  if (r.code !== 0) return null;
  let info;
  try { info = JSON.parse(r.stdout); } catch { return null; }
  const argv = info?.foreground?.argv ?? info?.argv ?? [];
  const at = argv.findIndex((a) => /(^|\/)(codex|pi)$/.test(String(a)));
  return {
    address,
    agent: at < 0 ? null : /pi$/.test(String(argv[at])) ? "pi" : "codex",
    isCodex: at >= 0 && !/pi$/.test(String(argv[at])),
    isAgent: at >= 0,
    cwd: info?.foreground?.cwd ?? info?.cwd ?? "",
    task: (at >= 0 ? argv.slice(at + 1) : []).map(String)
      .filter((a) => !a.startsWith("-") && a.length >= 12).pop() ?? "",
    title: info?.title ?? "",
    pid: info?.foreground?.pid ?? null,
  };
}

// The terminals that are alive right now, the codex ones first.
export async function codexTerminals() {
  const r = await hcRun(["ls", "--json"]);
  if (r.code !== 0) return [];
  let rows;
  try { rows = JSON.parse(r.stdout); } catch { return []; }
  const list = Array.isArray(rows?.terminals) ? rows.terminals : [];
  return list
    .filter((t) => t && t.state === "live")
    .map((t) => ({
      address: String(t.address ?? ""),
      isCodex: String(t.agent ?? "") === "codex",
      isPi: String(t.agent ?? "") === "pi",
      cwd: String(t.cwd ?? ""),
      title: String(t.name ?? "") || String(t.where ?? t.title ?? ""),
      status: String(t.status ?? ""),
    }))
    .sort((a, b) => Number(b.isCodex || b.isPi) - Number(a.isCodex || a.isPi) || a.address.localeCompare(b.address));
}

// Hands a text to a terminal: it is pasted and Enter is pressed, so the program in the
// terminal takes it as input. This is the same road the 待办 panel uses to push a plan
// back to the agent.
export async function send(address, text) {
  const r = await hcRun(["send", address, text, "--json"], 25000);
  if (r.code === 0) return { ok: true };
  const error = (r.stderr || r.stdout || `hc send 退出码 ${r.code}`).trim();
  return { ok: false, error: error.split("\n").pop() };
}

// The session log codex keeps open for a terminal. codex writes one log per session; a
// terminal's program may hold several (its subagents have their own), so the main one is
// the log whose session is not a subagent.
const LOGS = `pid="$1"
[ -n "$pid" ] || exit 3
lsof -p "$pid" 2>/dev/null | grep -oE '[^[:space:]]+\\.jsonl' | sort -u | while read -r f; do
  [ -f "$f" ] || continue
  case "$f" in *sessions*) ;; *) continue ;; esac
  head -n 1 "$f" | grep -q 'thread_source":"subagent' && continue
  stat -f '%m %N' "$f"
done | sort -rn | head -n 1 | cut -d' ' -f2-`;

export async function sessionLog(pid) {
  if (!pid) return null;
  const r = await sh(LOGS, [String(pid)], 12000);
  if (r.code !== 0) return null;
  const path = r.stdout.trim();
  return path || null;
}

// The tail of a session log: the agent's plan, and whether the requirement id shows up in it
// at all (which means the agent really got the text). Only the tail is read: a session log grows
// to megabytes and the interesting part is always recent.
const TAIL = `f="$1"; id="$2"
[ -f "$f" ] || exit 3
tail -c 2000000 "$f" | awk -v id="$id" '
  /"name"[[:space:]]*:[[:space:]]*"update_plan"/ { last=$0 }
  /"customType"[[:space:]]*:[[:space:]]*"rpiv-todo-state"/ { last=$0 }
  id != "" && index($0, id) > 0 { found++ }
  END { printf "%s\\n%d\\n", last, found+0 }
'`;

// What the agent wrote since the requirement was handed over: its plan, and whether it
// took the requirement in. A pi session keeps its whole todo list in one entry, so that entry
// alone says what the work looks like; a codex log needs the update_plan records around it.
export async function readAgentLog(log, requirementId) {
  if (!log) return { plan: null, received: false };
  const r = await sh(TAIL, [log, String(requirementId ?? "")], 12000);
  if (r.code !== 0) return { plan: null, received: false };
  const lines = r.stdout.split("\n");
  const plan = planFromAnyLog(lines[0] ?? "");
  const received = Number(lines[1] ?? 0) > 0;
  return { plan, received };
}

// The session log of a pi terminal: the newest one of its folder. codex keeps its log open (see
// above); pi does not, so the folder and the terminal's task are what names the session.
const PI_LOG = `d="$1"
[ -d "$d" ] || exit 0
ls -t "$d"/*.jsonl 2>/dev/null | head -n 1`;

export async function piLog(cwd) {
  const r = await sh(PI_LOG, [`${home()}/.pi/agent/sessions/${piDirName(cwd)}`], 8000);
  const path = r.stdout.trim();
  return path || null;
}

// The size and mtime of the log, so the panel can skip reading a log that did not change.
const STAT = `f="$1"
[ -f "$f" ] || exit 3
stat -f "%m %z" "$f"`;

export async function logStamp(path) {
  if (!path) return null;
  const r = await sh(STAT, [path], 8000);
  if (r.code !== 0) return null;
  return r.stdout.trim();
}
