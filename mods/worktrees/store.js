// Everything the panel needs from the machine: git, the core, and the processes that
// sit in a checkout.
//
// Only the git and core calls live here; the app's own state (spaces, agents) is read
// in main.js.
import { exec, hc, appHome, readTextFile, writeTextFile, focused, agents } from "herdr";
import { parseWorktrees, parseCounts, parseDirty, parseCwdPids } from "./model.js";

// The one runtime a worker runs on.
export const MODEL = "trae-cn/deepseek-v4.1-flash-max";

// One git call. `out` is trimmed, `err` keeps git's own words.
// Every call has a deadline: a git that hangs must not freeze the panel.
export async function git(args, cwd, timeout) {
  const r = await exec("git", args, { cwd, timeout: timeout ?? 15000 });
  const out = (r.stdout ?? "").trim();
  return { ok: r.code === 0, out, err: (r.stderr ?? r.stdout ?? "").trim() };
}

// What the panel remembers between copies: the shelf of finished checkouts, the
// repository it looked at last, and the last thing that went wrong.
//
// A file, not localStorage: the app gives every copy of a mod its own local
// storage, so two copies of this panel would not see each other's shelf.
export const statePath = () => `${appHome()}/data/worktrees/state.json`;

export async function readState() {
  const text = await readTextFile(statePath()).catch(() => null);
  const empty = { archived: [], last: "", error: "", done: [] };
  if (!text) return empty;
  try {
    const state = JSON.parse(text);
    return {
      archived: Array.isArray(state.archived) ? state.archived : [],
      last: String(state.last ?? ""),
      error: String(state.error ?? ""),
      done: Array.isArray(state.done) ? state.done : [],
    };
  } catch {
    return empty;
  }
}

// Saves the panel's state, merged with what is already in the file.
//
// Several copies of this panel share one file (the app gives each copy its own
// local storage), so a plain write would drop what another copy had saved.
// `replaceArchived` is for the one case where the whole shelf is the truth.
export async function saveState(state, { replaceArchived = false } = {}) {
  const path = statePath();
  const text = await readTextFile(path).catch(() => null);
  let current = {};
  try {
    current = text ? JSON.parse(text) : {};
  } catch {}
  const merged = {
    archived: replaceArchived
      ? [...new Set(state.archived ?? [])]
      : [...new Set([...(current.archived ?? []), ...(state.archived ?? [])])],
    last: state.last || current.last || "",
    error: state.error ?? current.error ?? "",
    done: [...new Set([...(current.done ?? []), ...(state.done ?? [])])].slice(-50),
  };
  await writeTextFile(path, `${JSON.stringify(merged, null, 2)}\n`, text).catch(() => {});
  return merged;
}

// The repository a folder belongs to: the main checkout it hangs off, and its name.
export async function repoOf(folder) {
  const [top, common] = await Promise.all([
    git(["rev-parse", "--path-format=absolute", "--show-toplevel"], folder),
    git(["rev-parse", "--path-format=absolute", "--git-common-dir"], folder),
  ]);
  if (!top.ok) return null;
  const dir = common.ok ? common.out : "";
  const main = dir.endsWith("/.git") ? dir.slice(0, -5) : dir || top.out;
  // The main checkout is the repository's root: a linked worktree is only one
  // of its checkouts, and every command should run in the same place.
  return { root: main, main, name: main.split("/").pop() };
}

// Every checkout of the repository a folder belongs to, the main one first.
export async function listWorktrees(folder) {
  const r = await git(["worktree", "list", "--porcelain"], folder);
  if (!r.ok) return [];
  return parseWorktrees(r.out);
}

// What one checkout looks like right now: its branch, how far it is from its remote,
// and how many paths are changed. The remote is the branch's own upstream; when it has
// none, the same branch on origin is used, and when that is missing too, nothing is
// compared (the panel says so rather than making up a number).
export async function stateOf(path) {
  const [branch, upstream, dirty] = await Promise.all([
    git(["symbolic-ref", "-q", "--short", "HEAD"], path),
    git(["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{upstream}"], path),
    git(["status", "--porcelain"], path),
  ]);
  const name = branch.ok ? branch.out : null;
  let ref = upstream.ok && upstream.out !== "" ? upstream.out : null;
  if (!ref && name) {
    const remote = await git(["rev-parse", "--verify", "--quiet", `refs/remotes/origin/${name}`], path);
    if (remote.ok) ref = `origin/${name}`;
  }
  const counts = ref ? await git(["rev-list", "--left-right", "--count", `HEAD...${ref}`], path) : null;
  const ahead = counts?.ok ? parseCounts(counts.out) : { ahead: 0, behind: 0 };
  return {
    branch: name,
    ahead: ahead.ahead,
    behind: ahead.behind,
    upstream: ref,
    dirty: parseDirty(dirty.out),
  };
}

// A new checkout: an existing branch is checked out, a new one starts from here.
export async function addWorktree(folder, path, branch) {
  const exists = await git(["show-ref", "--verify", "--quiet", `refs/heads/${branch}`], folder);
  const args = exists.ok ? ["worktree", "add", path, branch] : ["worktree", "add", "-b", branch, path, "HEAD"];
  const r = await git(args, folder, 600000);
  return { ok: r.ok, error: r.ok ? "" : r.err };
}

// Removes a checkout. The caller has saved whatever was in it.
export async function removeWorktree(folder, path) {
  const r = await git(["worktree", "remove", path], folder, 600000);
  return { ok: r.ok, error: r.ok ? "" : r.err };
}

// Saves the changes of a checkout onto a wip branch, so nothing is lost when it goes:
// the branch is made at the current HEAD and the changes are committed onto it.
export async function saveWip(path, branch) {
  const checkout = await git(["checkout", "-b", branch], path);
  if (!checkout.ok) return { ok: false, error: checkout.err };
  const add = await git(["add", "-A"], path);
  if (!add.ok) return { ok: false, error: add.err };
  const commit = await git(["commit", "-m", `wip: ${branch}`], path);
  if (!commit.ok) return { ok: false, error: commit.err };
  return { ok: true, branch };
}

// The processes whose working directory is inside a checkout.
export async function pidsIn(path) {
  const r = await exec("lsof", ["-nP", "+D", path], { timeout: 20000 }).catch(() => null);
  if (!r) return [];
  return parseCwdPids(r.stdout ?? "");
}

// Ends those processes, so the checkout can go away.
export async function killPids(pids) {
  const done = [];
  for (const pid of pids ?? []) {
    const r = await exec("kill", ["-TERM", String(pid)]).catch(() => null);
    if (r && r.code === 0) done.push(pid);
  }
  return done;
}

// What a worker can be started from. The role templates are gone: there is one
// runtime left, so that is what the panel offers.
export async function templates() {
  return [{ name: "pi", description: `pi · ${MODEL}` }];
}

// The core's terminals: the ones running now, with the folder they sit in.
export async function terminals() {
  const r = await hc(["ls", "--json"]);
  if (r.code !== 0) return [];
  try {
    return JSON.parse(r.stdout || "{}").terminals ?? [];
  } catch {
    return [];
  }
}

// The task text with the parent's address in it.
//
// The worker is a terminal of its own, so the $HC_TERMINAL_ID it sees is its own
// address, not the one that dispatched it. The address has to be written into the
// task. The note is ASCII on purpose: it travels through a shell into a terminal
// whose locale may not be UTF-8, and a mangled note is worse than an English one.
export function taskWithParent(task, parent) {
  const note = parent
    ? `[report] REQUIRED before you finish: run this command in the shell and wait for it to finish - hc send ${parent} "<one short line: what you did, which files>"
Do not skip it and do not only describe it: the parent session waits for this message, and stops waiting only when it arrives.`
    : `[report] REQUIRED before you finish: run "hc ls --table" to find the session that dispatched you (it is listed as the parent of yours), then run - hc send <parent-address> "<one short line: what you did, which files>"
Do not skip it and do not only describe it: the parent session waits for this message, and stops waiting only when it arrives.`;
  return `${String(task ?? "").trim()}\n\n${note}`;
}

// The session the worker reports back to.
//
// The panel sits in the left sidebar, so the terminal the person is in usually
// still has the keyboard and `focused()` names it. When the panel itself has the
// keyboard, `focused()` has no terminal; then the agent the layout shows is the
// one to write to. With neither, the task tells the worker to find its parent.
export function parentAddress() {
  const f = focused();
  if (f?.terminal) return f.terminal;
  if (f?.agent) return f.agent;
  const shown = agents().find((a) => a.focused);
  return shown?.address ?? "";
}

// Starts a worker in a checkout. The label puts it in that checkout's space, so it
// shows up in Herdr and its status is visible.
//
// The worker is pi, not a role template: the role templates are gone, and a worker
// that runs on a fixed model is easier to reason about than one picked from a list.
export async function startWorker({ name, cwd, task, spaceId, parent = parentAddress() }) {
  const args = ["run", "--bg", "--name", name, "--cwd", cwd];
  if (spaceId) args.push("--label", `herdr.space=${spaceId}`);
  args.push("--label", `musey.wt=${cwd}`);
  args.push("--", "pi", "--model", MODEL, taskWithParent(task, parent));
  const r = await hc(args);
  if (r.code !== 0) return { ok: false, error: (r.stderr || r.stdout || "派工失败").trim() };
  let address = "";
  try {
    address = JSON.parse(r.stdout || "{}").address ?? "";
  } catch {}
  return { ok: true, address };
}
