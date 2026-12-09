// Where the goals live on disk.
//
// One JSON file, read and written whole. Herdr's writeTextFile replaces the
// file atomically and refuses a write when the file changed under us, so two
// panels cannot lose each other's work. See docs/LoopX集成方案.md §5.2 for why
// this is not SQLite.
import { exec, appHome, readTextFile, writeTextFile } from "herdr";
import { parseState, serializeState, emptyState } from "./model.js";

export const dataDir = () => `${appHome()}/data/musey-goals`;
export const statePath = () => `${dataDir()}/goals.json`;

// The folder has to exist before the panel can watch it.
export async function ensureDir() {
  await exec("sh", ["-c", 'mkdir -p "$1"', "goals", dataDir()]);
}

export async function readState() {
  const text = await readTextFile(statePath()).catch(() => null);
  if (!text) return emptyState();
  return parseState(text);
}

export async function writeState(state) {
  await ensureDir();
  const path = statePath();
  const text = serializeState(state);
  const current = await readTextFile(path).catch(() => null);
  try {
    await writeTextFile(path, text, current);
  } catch {
    // Somebody wrote between our read and our write: take their version and
    // write over it once.
    await writeTextFile(path, text, await readTextFile(path).catch(() => null));
  }
}

