// The UI layer's own checks, under plain Node: node --test mods/goals/
//
// model.test.js only covers model.js, so main.js went out with a broken style
// chain and the panel was white on the real machine ("not a function"): gpui
// style methods are calls, and `.truncate` without brackets is a method
// reference, not a truncation. Two things are asserted here so that the next
// one of these cannot slip through a green model test:
//
//   1. every style method on an element chain is called
//   2. every name imported from gpui-kit / gpui-base / herdr exists in the
//      host's own type declarations
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MAIN = fs.readFileSync(path.join(HERE, "main.js"), "utf8");
const STORE = fs.readFileSync(path.join(HERE, "store.js"), "utf8");

// Where Herdr keeps its type declarations. The app writes a copy into every
// installed mod, so a machine that has the goals mod installed has one too.
const APP_HOME = process.env.HERDR_APP_HOME || path.join(os.homedir(), ".config", "herdr-app");
const KIT = firstExisting([
  path.join(APP_HOME, "gpui-kit.d.ts"),
  path.join(APP_HOME, "mods", "goals", "gpui-kit.d.ts"),
]);
const HERDR = firstExisting([
  path.join(APP_HOME, "herdr.d.ts"),
  path.join(APP_HOME, "mods", "goals", "herdr.d.ts"),
]);

function firstExisting(paths) {
  return paths.find((p) => fs.existsSync(p)) ?? null;
}

// ---- 1. style methods must be called ----

// The factories a gpui element chain starts from. A chain is one of these
// followed by `.name(...)` steps.
const ROOTS = ["div", "h_flex", "v_flex", "svg", "image", "Input.new", "Textarea.new"];

// String literals hold paths and command names, not code.
const stripStrings = (src) => src
  .replace(/`(?:[^`\\]|\\.)*`/g, "``")
  .replace(/"(?:[^"\\]|\\.)*"/g, '""')
  .replace(/'(?:[^'\\]|\\.)*'/g, "''");

// Index just past the bracket that matches the one at `i`.
function pastBracket(src, i) {
  const open = src[i];
  const close = open === "(" ? ")" : "]";
  let depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === open) depth++;
    else if (src[i] === close && --depth === 0) return i + 1;
  }
  return i;
}

// Every `.name` on an element chain that is not called.
function uncalledMethods(src) {
  const code = stripStrings(src);
  const found = [];
  for (const root of ROOTS) {
    let at = -1;
    while ((at = code.indexOf(root, at + 1)) !== -1) {
      if (/[A-Za-z0-9_$]/.test(code[at - 1] ?? "")) continue; // a longer name
      let i = at + root.length;
      while (code[i] === " ") i++;
      if (code[i] === "(") i = pastBracket(code, i);
      for (;;) {
        let j = i;
        while (code[j] === " ") j++;
        if (code[j] !== ".") break;
        j++;
        while (code[j] === " ") j++;
        const name = /^[A-Za-z_][A-Za-z0-9_]*/.exec(code.slice(j));
        if (!name) break;
        j += name[0].length;
        let k = j;
        while (code[k] === " ") k++;
        if (code[k] === "(") { i = pastBracket(code, k); continue; }
        found.push({ name: name[0], line: code.slice(0, j).split("\n").length });
        i = j;
      }
    }
  }
  return found;
}

test("a style method left uncalled is found", () => {
  // The check itself, on the two shapes that broke the panel.
  assert.deepEqual(uncalledMethods("div().flex_none.text_size(12)").map((f) => f.name), ["flex_none"]);
  assert.deepEqual(uncalledMethods("div().flex_1().min_w(0).truncate.child(x)").map((f) => f.name), ["truncate"]);
  assert.deepEqual(uncalledMethods("div().flex_none().truncate().child(x)"), []);
});

test("every style method on an element chain is called", () => {
  const found = uncalledMethods(MAIN);
  assert.deepEqual(found, [], found.map((f) => `${f.name} at main.js:${f.line}`).join(", "));
});

// ---- 2. the imports have to exist ----

// The named imports of a file, by module.
function importsOf(src) {
  const out = {};
  for (const m of src.matchAll(/import\s*\{([^}]*)\}\s*from\s*"([^"]+)"/g)) {
    const names = m[1].split(",").map((s) => s.trim()).filter(Boolean)
      .map((s) => s.split(/\s+as\s+/)[0].trim());
    out[m[2]] = [...(out[m[2]] ?? []), ...names];
  }
  return out;
}

// The body of `declare module "name" { ... }`.
function moduleBlock(dts, name) {
  const at = dts.indexOf(`declare module "${name}" {`);
  if (at < 0) return "";
  const open = dts.indexOf("{", at);
  let depth = 0;
  for (let i = open; i < dts.length; i++) {
    if (dts[i] === "{") depth++;
    else if (dts[i] === "}" && --depth === 0) return dts.slice(open + 1, i);
  }
  return "";
}

// Every name a declaration file exports.
function exportsOf(block) {
  const names = new Set();
  for (const m of block.matchAll(
    /\bexport\s+(?:declare\s+)?(?:abstract\s+)?(?:function|const|let|var|class|interface|type|enum)\s+([A-Za-z_][A-Za-z0-9_]*)/g,
  )) names.add(m[1]);
  return names;
}

// The names a local module exports.
function localExports(file) {
  const names = new Set();
  for (const m of fs.readFileSync(path.join(HERE, file), "utf8").matchAll(
    /\bexport\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z_][A-Za-z0-9_]*)/g,
  )) names.add(m[1]);
  return names;
}

test("the local imports are exported", () => {
  const files = { "./model.js": localExports("model.js"), "./store.js": localExports("store.js") };
  for (const src of [MAIN, STORE]) {
    for (const [mod, names] of Object.entries(importsOf(src))) {
      if (!files[mod]) continue;
      for (const name of names) {
        assert.ok(files[mod].has(name), `${mod} 没有导出 ${name}`);
      }
    }
  }
});

test("every name imported from gpui-kit, gpui-base and herdr exists", {
  skip: !KIT || !HERDR ? "本机没有 herdr-app 的 d.ts（先装上 Herdr 才能查）" : false,
}, () => {
  const kit = fs.readFileSync(KIT, "utf8");
  const modules = {
    "gpui-kit": exportsOf(moduleBlock(kit, "gpui-kit")),
    "gpui-base": exportsOf(moduleBlock(kit, "gpui-base")),
    "herdr": exportsOf(fs.readFileSync(HERDR, "utf8")),
  };
  for (const src of [MAIN, STORE]) {
    for (const [mod, names] of Object.entries(importsOf(src))) {
      const exports = modules[mod];
      if (!exports) continue;
      for (const name of names) {
        assert.ok(exports.has(name), `${mod} 没有 ${name}`);
      }
    }
  }
});
