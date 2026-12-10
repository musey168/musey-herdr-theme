// The prompt templates' own rules, under plain Node: node --test mods/hc-templates/
//
// The 角色模板 feature is gone. These tests keep the rest honest: how a prompt is grouped,
// which folder it belongs in, and — most of all — that nothing of the deleted feature creeps
// back into the panel.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  parseTemplate, field, groupOf, groupEntries, scopeOf, scopeValue, UNCATEGORIZED,
  SCOPE_GLOBAL, SCOPE_PROJECT, nameProblem, copyName, oneLine, splitDescription,
  promptText, placeholders, promptStarter, promptBase, serializeTemplate, parseListing,
} from "./model.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MAIN = fs.readFileSync(path.join(HERE, "main.js"), "utf8");
const STORE = fs.readFileSync(path.join(HERE, "store.js"), "utf8");

const prompt = (over = {}) => {
  const parsed = parseTemplate(over.text ?? "---\nname: x\ndescription: d\n---\nbody");
  return { name: over.name ?? "x", path: over.path ?? "/p/x.md", link: false, real: null, parsed };
};

// ---- grouping ----

test("a prompt without a group goes to the uncategorized group", () => {
  assert.equal(groupOf(parseTemplate("---\nname: x\n---\nbody")), UNCATEGORIZED);
  assert.equal(groupOf(parseTemplate("---\nname: x\ngroup: 评审\n---\nbody")), "评审");
});

test("groups come back in order, the uncategorized one last", () => {
  const entries = [
    prompt({ name: "b", text: "---\nname: b\ngroup: 评审\n---\n" }),
    prompt({ name: "a", text: "---\nname: a\ngroup: 评审\n---\n" }),
    prompt({ name: "z", text: "---\nname: z\n---\n" }),
    prompt({ name: "c", text: "---\nname: c\ngroup: 归档\n---\n" }),
  ];
  const groups = groupEntries(entries);
  assert.deepEqual(groups.map(([name]) => name), ["归档", "评审", UNCATEGORIZED]);
  assert.deepEqual(groups[1][1].map((e) => e.name), ["a", "b"], "a group keeps its prompts in name order");
  assert.equal(groups[2][1][0].name, "z");
});

test("one group per name, every prompt in exactly one", () => {
  const entries = [prompt({ name: "a" }), prompt({ name: "b", text: "---\nname: b\ngroup: g\n---\n" })];
  const seen = groupEntries(entries).flatMap(([, list]) => list.map((e) => e.name));
  assert.deepEqual(seen.sort(), ["a", "b"]);
});

// ---- scope ----

test("a prompt without a scope belongs to the global folder", () => {
  assert.equal(scopeOf(parseTemplate("---\nname: x\n---\n")), SCOPE_GLOBAL);
  assert.equal(scopeOf(parseTemplate("---\nname: x\nscope: project\n---\n")), SCOPE_PROJECT);
});

test("a global prompt keeps no scope line, a project one is marked", () => {
  const global = parseTemplate("---\nname: x\n---\n");
  assert.equal(scopeValue(global, SCOPE_GLOBAL), "");
  const project = parseTemplate("---\nname: x\nscope: project\n---\n");
  assert.equal(scopeValue(project, SCOPE_PROJECT), SCOPE_PROJECT);
  assert.equal(scopeValue(project, SCOPE_GLOBAL), SCOPE_GLOBAL);
});

// ---- names and text ----

test("a name that cannot be a file name is refused", () => {
  assert.equal(nameProblem(""), "给它起个名字");
  assert.equal(nameProblem("a.md"), "不带 .md");
  assert.equal(nameProblem("有中文"), "用字母、数字、点、横杠或下划线，且必须以字母或数字开头");
  assert.equal(nameProblem("ok"), null);
  assert.equal(nameProblem("ok", ["OK"]), "ok 已经存在");
  assert.equal(nameProblem("ok", ["OK"], "ok"), null, "the same name is not a clash with itself");
});

test("a copy gets a free name", () => {
  assert.equal(copyName("review", []), "review-copy");
  assert.equal(copyName("review", ["review-copy"]), "review-copy-2");
  assert.equal(copyName("review", ["review-copy", "review-copy-2"]), "review-copy-3");
});

test("what gets pasted is the command, or the body when there is no command", () => {
  assert.equal(promptText(parseTemplate("---\nname: x\ncommand: run me\n---\nbody")), "run me");
  assert.equal(promptText(parseTemplate("---\nname: x\n---\nthe body")), "the body");
});

test("the placeholders a pasted prompt still needs are listed", () => {
  assert.deepEqual(placeholders("写 $1 和 $ARGUMENTS 与 ${2:-x}"), ["$1", "$ARGUMENTS", "${2:-x}"]);
  assert.deepEqual(placeholders("没有"), []);
});

test("a description splits into what it does and when to use it", () => {
  const d = splitDescription("先调研再写。适合写文档的时候用。");
  assert.equal(d.what, "先调研再写。");
  assert.equal(d.when, "适合写文档的时候用。");
  assert.deepEqual(splitDescription("只有一句"), { what: "只有一句", when: "" });
});

test("a new prompt starts as a blank three-line body", () => {
  assert.match(promptStarter(), /这个提示词要达成什么/);
  assert.equal(field(promptBase(), "name"), "");
});

test("the text round-trips through the frontmatter", () => {
  const parsed = parseTemplate("---\nname: a\ndescription: d\n---\nthe body");
  const text = serializeTemplate(parsed, { name: "b", description: "e", group: "", scope: "", args: "", command: "" }, "new body");
  const back = parseTemplate(text);
  assert.equal(field(back, "name"), "b");
  assert.equal(field(back, "description"), "e");
  assert.equal(back.body, "new body");
});

test("the listing script's lines become entries", () => {
  const { entries } = parseListing("L\t/p/a.md\t/r/a.md\nF\t/p/b.md\t/p/b.md\n");
  assert.deepEqual(entries.map((e) => [e.name, e.link, e.real]), [
    ["a", true, "/r/a.md"],
    ["b", false, "/p/b.md"],
  ]);
});

// ---- the deleted feature stays deleted ----

test("the panel holds no trace of the 角色模板 feature", () => {
  for (const word of ["角色", "roles", "templatesDir", "skillshare", "starterText", "commandProblem", "modelOf", "programOf"]) {
    assert.ok(!MAIN.includes(word), `main.js 里还有「${word}」`);
    assert.ok(!STORE.includes(word), `store.js 里还有「${word}」`);
  }
});

test("the panel reads and writes the prompt folders only", () => {
  assert.ok(MAIN.includes("loadPrompts"), "面板还得读提示词");
  assert.ok(MAIN.includes("promptsDir()"), "面板还得写全局提示词");
  assert.ok(MAIN.includes("projectPromptsDir"), "面板还得支持项目提示词");
  assert.ok(!STORE.includes("herdr-core/templates"), "不能再读角色模板目录");
});

test("the icon of the deleted run button is gone", () => {
  assert.equal(fs.existsSync(path.join(HERE, "icons", "play.svg")), false, "icons/play.svg 还在");
});
