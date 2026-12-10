// The prompt folders on this computer: read them and change them.
//
// A template may be a plain file or a symlink. Herdr's writeTextFile replaces a file atomically,
// which would turn a link into a plain file, so every write goes to the link's target.
import { exec, home, readTextFile, writeTextFile } from "herdr";
import { parseTemplate, parseListing } from "./model.js";

export const promptsDir = () => `${home()}/.config/herdr-core/prompts`;

const PATHS = 'PATH="$HOME/.local/bin:$HOME/go/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"; export PATH';
async function sh(script, args = [], timeout = 30000) {
  const r = await exec("sh", ["-c", `${PATHS}\n${script}`, "hc-templates", ...args], { timeout });
  if (r.code !== 0) throw new Error((r.stderr || r.stdout || `exit ${r.code}`).trim().split("\n").pop());
  return r.stdout;
}

const LIST = `d="$1"
if [ -d "$d" ]; then
  echo D
  for f in "$d"/*.md; do
    if [ -L "$f" ]; then
      r=$(realpath "$f" 2>/dev/null || readlink -f "$f" 2>/dev/null || true)
      printf 'L\\t%s\\t%s\\n' "$f" "$r"
    elif [ -f "$f" ]; then
      printf 'F\\t%s\\t%s\\n' "$f" "$f"
    fi
  done
fi
true`;

// The repo root of a folder: the nearest ancestor with a .git. Null when there is none.
export async function repoRoot(cwd) {
  if (!cwd) return null;
  const r = await sh(`d="$1"
while [ -n "$d" ] && [ "$d" != "/" ]; do
  if [ -e "$d/.git" ]; then echo "$d"; exit 0; fi
  d=$(dirname "$d")
done
exit 1`, [cwd]).catch(() => null);
  return r ? r.trim() : null;
}

// The project's own prompt folder: <repo root>/.musey/prompts. Null when there is no repo.
export async function projectPromptsDir(cwd) {
  const root = await repoRoot(cwd);
  return root ? `${root}/.musey/prompts` : null;
}

// One prompt folder: the .md files in it.
async function loadFolder(dir, scope) {
  const out = await sh(LIST, [dir]);
  const { entries } = parseListing(out);
  await Promise.all(entries.map(async (e) => {
    const text = await readTextFile(e.real ?? e.path).catch(() => null);
    e.broken = text === null;
    e.text = text ?? "";
    e.parsed = parseTemplate(e.text);
    e.scope = scope;
    e.dir = dir;
  }));
  return { entries, exists: out.includes("D\n"), dir };
}

// The prompt folders: the global one, and the project's when a repo is in sight.
// `entries` holds them both, each tagged with its scope.
export async function loadPrompts(projectDir = null) {
  const global = await loadFolder(promptsDir(), "global");
  const project = projectDir ? await loadFolder(projectDir, "project") : null;
  return {
    entries: [...global.entries, ...(project?.entries ?? [])],
    exists: global.exists,
    dir: global.dir,
    project,
  };
}

// Saves new text over a template, only if the file still holds what was loaded.
export async function save(entry, text) {
  const now = await readTextFile(entry.real);
  if (now !== entry.text) throw new Error("It changed on disk; reload it first");
  await writeTextFile(entry.real, text, entry.text);
}

// Writes a new template into a prompt folder. Returns its name.
export async function create(name, text, dir = promptsDir()) {
  const at = dir;
  const real = `${at}/${name}.md`;
  await sh('mkdir -p "$1"', [at]);
  await writeTextFile(real, text, null);
  return name;
}

// Deletes the template: the link and the file it points to, or the plain file.
export async function remove(entry) {
  await sh('rm -f -- "$1"; [ -z "$2" ] || [ "$2" = "$1" ] || rm -f -- "$2"', [entry.path, entry.real ?? ""]);
}

// Moves a template to another folder under a new name: writes it there, drops it here.
export async function move(entry, dir, name, text) {
  await sh('mkdir -p "$1"', [dir]);
  const real = `${dir}/${name}.md`;
  await writeTextFile(real, text, null);
  await remove(entry);
  return real;
}
