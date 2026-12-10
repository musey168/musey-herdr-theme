// What the worktree panel sends out, checked against the source:
//
//   1. the worker is pi, on one fixed model
//   2. the task carries the address of the session that dispatched it
//
// store.js cannot be imported here (it imports "herdr", which only exists
// inside the app), so these checks read the file. model.test.js and ui.test.js
// cover the rest.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const STORE = fs.readFileSync(path.join(HERE, "store.js"), "utf8");

test("the worker is pi, on the one fixed model", () => {
  assert.match(STORE, /export const MODEL = "trae-cn\/deepseek-v4\.1-flash-max"/);
  assert.match(STORE, /args\.push\("--", "pi", "--model", MODEL,/);
});

test("no role template is started any more", () => {
  assert.doesNotMatch(STORE, /args\.push\(template/);
  assert.doesNotMatch(STORE, /hc templates/);
});

test("the task tells the worker to report to the parent session", () => {
  assert.match(STORE, /hc send \$\{parent\}/);
  assert.match(STORE, /export function parentAddress\(\)/);
  assert.match(STORE, /parent = parentAddress\(\)/);
});

test("the note is plain ASCII, so a shell with a narrow locale cannot mangle it", () => {
  const note = /const note = parent[\s\S]*?;\n/.exec(STORE)?.[0] ?? "";
  assert.ok(note, "找不到 taskWithParent 里的提示");
  assert.doesNotMatch(note, /[^\x00-\x7F]/);
});
