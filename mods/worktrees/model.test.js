// The worktree list, the numbers on each row and the shelf, under plain Node:
// node --test mods/worktrees/
import test from "node:test";
import assert from "node:assert/strict";
import {
  parseWorktrees, branchOf, parseCounts, aheadBehind, parseDirty, splitShelf,
  slug, defaultPath, wipName, parseCwdPids, terminalsIn, dotFor, worstDot,
  needsYou, workerName, isAgent, propSignature, propDone, markPropDone,
} from "./model.js";

const LIST = `worktree /Users/csb/Desktop/musey-herdr-theme
HEAD aa87e04
branch refs/heads/main

worktree /Users/csb/Desktop/musey-herdr-theme-wt-roles
HEAD 0556731
branch refs/heads/feat/role-dispatch

worktree /Users/csb/Desktop/musey-herdr-theme-wt-loose
HEAD 0556731
detached
`;

test("reads every checkout, the main one first", () => {
  const list = parseWorktrees(LIST);
  assert.equal(list.length, 3);
  assert.equal(list[0].path, "/Users/csb/Desktop/musey-herdr-theme");
  assert.equal(list[0].main, true);
  assert.equal(list[0].branch, "main");
  assert.equal(list[1].main, false);
  assert.equal(list[1].branch, "feat/role-dispatch");
  assert.equal(list[2].detached, true);
  assert.equal(list[2].branch, null);
});

test("names the branch a checkout is on", () => {
  const list = parseWorktrees(LIST);
  assert.equal(branchOf(list[1]), "feat/role-dispatch");
  assert.equal(branchOf(list[2]), "(detached)");
});

test("reads ahead and behind from the count", () => {
  assert.deepEqual(parseCounts("2\t3"), { ahead: 2, behind: 3 });
  assert.deepEqual(parseCounts(""), { ahead: 0, behind: 0 });
  assert.equal(aheadBehind({ ahead: 2, behind: 3 }), "↑2 ↓3");
  assert.equal(aheadBehind({ ahead: 0, behind: 0 }), "");
  assert.equal(aheadBehind({ ahead: 1, behind: 0 }), "↑1");
});

test("counts the changed paths", () => {
  assert.equal(parseDirty(" M a.js\n?? b.js\n"), 2);
  assert.equal(parseDirty(""), 0);
});

test("keeps the finished ones on the shelf", () => {
  const items = [{ path: "/a" }, { path: "/b" }];
  const { live, shelf } = splitShelf(items, ["/b"]);
  assert.deepEqual(live.map((i) => i.path), ["/a"]);
  assert.deepEqual(shelf.map((i) => i.path), ["/b"]);
});

test("makes a folder name out of a branch", () => {
  assert.equal(slug("feat/role-dispatch"), "feat-role-dispatch");
  assert.equal(slug("///"), "worktree");
  assert.equal(defaultPath("/Users/csb", "/Users/csb/Desktop/musey-herdr-theme", "feat/x"),
    "/Users/csb/Desktop/musey-herdr-theme-wt-feat-x");
});

test("names the branch a deleted checkout is saved to", () => {
  const name = wipName("feat/x", new Date("2026-12-09T10:30:00"));
  assert.match(name, /^wip\/feat-x-\d{8}-\d{4}$/);
});

test("finds the processes sitting in a checkout", () => {
  const text = `zsh 501 csb cwd 55 1 0x1 123 /Users/csb/Desktop/wt
zsh 502 csb 3u 55 1 0x1 123 /Users/csb/Desktop/wt/file.txt
`;
  assert.deepEqual(parseCwdPids(text), [501]);
});

test("knows which terminals belong to a checkout", () => {
  const terminals = [
    { address: "t1", cwd: "/Users/csb/Desktop/wt" },
    { address: "t2", cwd: "/Users/csb/Desktop/wt/sub" },
    { address: "t3", cwd: "/Users/csb/Desktop/other" },
  ];
  assert.deepEqual(terminalsIn(terminals, "/Users/csb/Desktop/wt").map((t) => t.address), ["t1", "t2"]);
});

test("picks the dot each state gets", () => {
  assert.equal(dotFor("blocked"), "wait");
  assert.equal(dotFor("done"), "done");
  assert.equal(dotFor("error"), "blocked");
  assert.equal(dotFor("working"), "working");
  assert.equal(dotFor("idle"), "idle");
});

test("the most urgent state wins the row", () => {
  assert.equal(worstDot([{ status: "idle" }, { status: "working" }, { status: "done" }]), "done");
  assert.equal(worstDot([{ status: "idle" }, { status: "blocked" }]), "wait");
  assert.equal(worstDot([{ status: "error" }, { status: "working" }]), "blocked");
  assert.equal(worstDot([]), "idle");
});

test("counts the agents waiting for the person", () => {
  assert.equal(needsYou([{ status: "blocked" }, { status: "working" }, { status: "blocked" }]), 2);
  assert.equal(needsYou([]), 0);
});

test("gives every worker its own name", () => {
  assert.equal(workerName("feat/x"), "wt-feat-x");
  assert.equal(workerName("feat/x", ["wt-feat-x"]), "wt-feat-x-2");
});

test("a props command has the same fingerprint every time", () => {
  const command = { action: "create", branch: "feat/x", path: "/tmp/x" };
  assert.equal(propSignature(command), propSignature({ ...command }));
  // The app's own fields (an overlay id, a tab id) must not change it.
  assert.equal(propSignature({ ...command, overlay: "abc" }), propSignature(command));
  assert.notEqual(propSignature({ ...command, branch: "feat/y" }), propSignature(command));
});

test("a shell in a checkout is not an agent", () => {
  assert.equal(isAgent({ agent: "codex" }), true);
  assert.equal(isAgent({ agent: "zsh" }), false);
  assert.equal(isAgent({ agent: "bash" }), false);
  assert.equal(isAgent({}), false);
});

test("a command that already ran is not run again", () => {
  const state = { done: [] };
  const signature = propSignature({ action: "create", branch: "feat/x" });
  assert.equal(propDone(state, signature), false);
  markPropDone(state, signature);
  assert.equal(propDone(state, signature), true);
  // The list stays short.
  for (let i = 0; i < 60; i++) markPropDone(state, propSignature({ action: "create", branch: `feat/${i}` }));
  assert.equal(state.done.length, 50);
});
