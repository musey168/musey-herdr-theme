// What a prompt template is, as text. No Herdr imports, so the tests run it under plain Node.
//
// A template is `<folder>/<name>.md`: frontmatter (`name`, `description`, `command`) between
// `---` lines, then the body that gets pasted into a chat box. The name field is not the file
// name; every value is read as the raw text after `key:` (quotes are kept as typed), so values
// are written plain, on one line.

export const KNOWN = ["name", "description", "scope", "args", "group", "command"];
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

// { fields: [[key, value]...] in file order (unknown keys kept), body, hasFrontmatter }.
export function parseTemplate(text) {
  const src = String(text ?? "").replace(/^﻿/, "");
  const m = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(src);
  if (!m) return { fields: [], body: src, hasFrontmatter: false };
  const fields = [];
  for (const line of m[1].split(/\r?\n/)) {
    const at = line.indexOf(":");
    if (at <= 0) { fields.push([null, line]); continue; } // kept verbatim on write
    fields.push([line.slice(0, at).trim(), line.slice(at + 1).trim()]);
  }
  return { fields, body: src.slice(m[0].length), hasFrontmatter: true };
}

export const field = (parsed, key) => parsed.fields.find(([k]) => k === key)?.[1] ?? "";

// A description in two halves: what the prompt does, and the tail that says when to use it.
// A description that marks that tail with 适合 splits there; anything else splits at its last
// full stop.
export function splitDescription(desc) {
  const s = String(desc ?? "").trim();
  const at = s.indexOf("适合");
  if (at >= 0) return { what: s.slice(0, at).trim(), when: s.slice(at).trim() };
  const stops = [...s.matchAll(/[。.!?！？]/g)].map((m) => m.index).filter((i) => i < s.length - 1);
  const cut = stops.pop();
  if (cut === undefined) return { what: s, when: "" };
  return { what: s.slice(0, cut + 1).trim(), when: s.slice(cut + 1).trim() };
}

// What a prompt puts into the chat box: its `command` field, or its whole body.
export const promptText = (parsed) => (field(parsed, "command") || parsed.body || "").trim();

// The group a template shows under. A template without one goes to 未分类.
export const UNCATEGORIZED = "未分类";
export const groupOf = (parsed) => field(parsed, "group").trim() || UNCATEGORIZED;

// Which folder a prompt belongs to: the project's own, or the global one.
export const SCOPE_GLOBAL = "global";
export const SCOPE_PROJECT = "project";
export const scopeOf = (parsed) => field(parsed, "scope").trim() || SCOPE_GLOBAL;
export const argsOf = (parsed) => field(parsed, "args").trim();
// The scope to write back: a prompt that stays global keeps no scope line at all.
export const scopeValue = (parsed, scope) =>
  (field(parsed, "scope").trim() ? scope : scope === SCOPE_GLOBAL ? "" : scope);

// The placeholders a prompt body may hold, for the note that says they need replacing.
const PLACEHOLDER = /\$\{[^}]*\}|\$ARGUMENTS|\$\d+/g;
export const placeholders = (text) => [...new Set(String(text ?? "").match(PLACEHOLDER) ?? [])];

// Entries by group: the groups by name (未分类 last), the entries in a group by name.
export function groupEntries(entries) {
  const groups = new Map();
  for (const e of entries) {
    const g = groupOf(e.parsed);
    const list = groups.get(g);
    if (list) list.push(e);
    else groups.set(g, [e]);
  }
  const out = [...groups.entries()].map(([name, list]) => [name, list.sort((a, b) => a.name.localeCompare(b.name))]);
  out.sort((a, b) => (a[0] === UNCATEGORIZED) - (b[0] === UNCATEGORIZED) || a[0].localeCompare(b[0]));
  return out;
}

// The template's text with `values` ({ name, description, command }) set and every other line kept.
export function serializeTemplate(parsed, values, body) {
  const fields = parsed.fields.map(([k, v]) => [k, v]);
  for (const key of KNOWN) {
    const v = oneLine(values[key] ?? "");
    const i = fields.findIndex(([k]) => k === key);
    if (i >= 0) fields[i][1] = v;
    else if (v) fields.splice(KNOWN.indexOf(key), 0, [key, v]);
  }
  const head = fields.map(([k, v]) => (k === null ? v : v ? `${k}: ${v}` : `${k}:`)).join("\n");
  return `---\n${head}\n---\n${body ?? ""}`;
}

export const oneLine = (s) => String(s ?? "").replace(/[\r\n]+/g, " ").trim();

// An error message, or null when `name` can be a template file name.
export function nameProblem(name, taken = [], current = null) {
  const n = String(name ?? "").trim();
  if (!n) return "给它起个名字";
  if (n.toLowerCase().endsWith(".md")) return "不带 .md";
  if (!NAME.test(n)) return "用字母、数字、点、横杠或下划线，且必须以字母或数字开头";
  if (n.length > 64) return "请控制在 64 个字符以内";
  if (n !== current && taken.some((t) => t.toLowerCase() === n.toLowerCase())) return `${n} 已经存在`;
  return null;
}

// A free name for a copy: reviewer-copy, reviewer-copy-2, ...
export function copyName(name, taken) {
  const lower = new Set(taken.map((t) => t.toLowerCase()));
  let n = `${name}-copy`;
  for (let i = 2; lower.has(n.toLowerCase()); i++) n = `${name}-copy-${i}`;
  return n;
}

// A new prompt's body: three lines that say what to write there.
export function promptStarter() {
  return [
    "这个提示词要达成什么：（写清插进去之后模型该做什么）",
    "什么时候用：（什么场景下插它）",
    "正文写在这里：插进对话框的就是下面这些内容。",
    "",
  ].join("\n");
}

// A new prompt's frontmatter: the three fields, empty. The command field stays empty, so
// the body is what gets pasted.
export function promptBase() {
  return parseTemplate("---\nname:\ndescription:\ncommand:\n---\n");
}

export const basename = (p) => String(p).split("/").pop();

// `ls`-style lines from the listing script: "L\t<path>\t<real>", "F\t<path>\t<path>".
export function parseListing(stdout) {
  const entries = [];
  for (const line of String(stdout ?? "").split("\n")) {
    const [kind, path, real] = line.split("\t");
    if ((kind !== "L" && kind !== "F") || !path) continue;
    entries.push({ name: basename(path).replace(/\.md$/, ""), path, link: kind === "L", real: real || null });
  }
  entries.sort((a, b) => a.name.localeCompare(b.name));
  return { entries };
}

// A short home-relative path for display.
export const tilde = (p, home) => (home && String(p).startsWith(home + "/") ? `~${String(p).slice(home.length)}` : String(p));
