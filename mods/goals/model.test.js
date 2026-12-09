// The rules the panel enforces, under plain Node: node --test mods/goals/
import test from "node:test";
import assert from "node:assert/strict";
import {
  parseState, serializeState, emptyState, summary, filterGoals, insertText,
  doneProblem, canComplete, isStuck, upsertGoal, upsertResult, removeGoal,
  removeResult, goalOf, resultOf, titleProblem, criteriaProblem, STUCK_AFTER_MS,
} from "./model.js";

const goal = (over = {}) => ({
  id: "g1", title: "把面板做出来", intent: "让目标看得见", due: "", done: false,
  createdAt: 0, updatedAt: 0, results: [], ...over,
});
const result = (over = {}) => ({
  id: "r1", title: "调研文档写完", criteria: "每条结论都能指到出处", evidence: "",
  verifiedBy: "", status: "todo", createdAt: 0, updatedAt: 0, ...over,
});

test("a broken file reads as an empty list instead of throwing", () => {
  assert.deepEqual(parseState("{not json"), emptyState());
  assert.deepEqual(parseState("null"), emptyState());
  assert.deepEqual(parseState('{"goals":{}}'), emptyState());
});

test("a goal keeps its results", () => {
  const s = parseState(JSON.stringify({ goals: [goal({ results: [result()] })] }));
  assert.equal(s.goals.length, 1);
  assert.equal(s.goals[0].results[0].title, "调研文档写完");
  assert.equal(resultOf(s, "g1", "r1").criteria, "每条结论都能指到出处");
});

test("an unknown status falls back to todo", () => {
  const s = parseState(JSON.stringify({ goals: [goal({ results: [result({ status: "wat" })] })] }));
  assert.equal(s.goals[0].results[0].status, "todo");
});

test("a result is done only with evidence or a human sign-off", () => {
  assert.equal(doneProblem(result()), "完成要填证据，或勾上「已人工验收」");
  assert.equal(canComplete(result()), false);
  assert.equal(canComplete(result({ evidence: "docs/x.md" })), true);
  assert.equal(canComplete(result({ verifiedBy: "2026-12-09" })), true);
});

test("a title and a criterion are both required", () => {
  assert.equal(titleProblem("  "), "写个标题");
  assert.equal(titleProblem("ok"), null);
  assert.equal(criteriaProblem(""), "写上验收标准：凭什么算做完");
  assert.equal(criteriaProblem("ok"), null);
});

test("stuck means a written criterion that has not moved for a week", () => {
  const now = 100 * STUCK_AFTER_MS;
  const old = { ...result(), updatedAt: now - STUCK_AFTER_MS - 1 };
  assert.equal(isStuck(old, now), true);
  assert.equal(isStuck({ ...old, status: "doing" }, now), false);
  assert.equal(isStuck({ ...old, criteria: "" }, now), false);
  assert.equal(isStuck(result({ updatedAt: now - 1000 }), now), false);
});

test("the summary counts goals, results, done and stuck", () => {
  const now = 100 * STUCK_AFTER_MS;
  const s = {
    version: 1,
    goals: [
      goal({ results: [
        result({ status: "done" }),
        result({ id: "r2", status: "todo", updatedAt: now - STUCK_AFTER_MS - 1 }),
      ] }),
      goal({ id: "g2", results: [result({ id: "r3", status: "doing" })] }),
    ],
  };
  const s2 = summary(s, now);
  assert.deepEqual(s2, { goals: 2, results: 3, done: 1, stuck: 1 });
});

test("the search reaches the goal, the result, the criterion and the evidence", () => {
  const s = { version: 1, goals: [goal({ results: [result({ evidence: "docs/a.md" })] })] };
  assert.equal(filterGoals(s, { query: "面板" }).length, 1);
  assert.equal(filterGoals(s, { query: "调研" })[0].results.length, 1);
  assert.equal(filterGoals(s, { query: "指到出处" })[0].results.length, 1);
  assert.equal(filterGoals(s, { query: "a.md" })[0].results.length, 1);
  assert.equal(filterGoals(s, { query: "没有" }).length, 0);
});

test("the status filter keeps only the results in that state", () => {
  const s = { version: 1, goals: [goal({ results: [
    result({ status: "todo" }), result({ id: "r2", status: "done" }),
  ] })] };
  assert.equal(filterGoals(s, { status: "done" })[0].results.length, 1);
  assert.equal(filterGoals(s, { status: "done" })[0].results[0].status, "done");
  assert.equal(filterGoals(s, { status: "all" })[0].results.length, 2);
});

test("the text for the terminal carries the goal, the criterion and the evidence", () => {
  const text = insertText(goal(), result({ evidence: "docs/x.md" }));
  assert.match(text, /【目标】把面板做出来/);
  assert.match(text, /【结果】调研文档写完/);
  assert.match(text, /【验收标准】每条结论都能指到出处/);
  assert.match(text, /【证据】docs\/x\.md/);
});

test("no evidence means no evidence line", () => {
  const text = insertText(goal(), result());
  assert.doesNotMatch(text, /【证据】/);
  assert.doesNotMatch(text, /【已人工验收】/);
});

test("a goal and a result are added, changed and removed", () => {
  let s = upsertGoal(emptyState(), goal());
  assert.equal(goalOf(s, "g1").title, "把面板做出来");
  s = upsertResult(s, "g1", result());
  assert.equal(goalOf(s, "g1").results.length, 1);
  s = upsertResult(s, "g1", result({ title: "改了" }));
  assert.equal(goalOf(s, "g1").results.length, 1);
  assert.equal(goalOf(s, "g1").results[0].title, "改了");
  s = removeResult(s, "g1", "r1");
  assert.equal(goalOf(s, "g1").results.length, 0);
  s = removeGoal(s, "g1");
  assert.equal(s.goals.length, 0);
});

test("the file round-trips", () => {
  const s = upsertResult(upsertGoal(emptyState(), goal()), "g1", result());
  const back = parseState(serializeState(s));
  assert.equal(back.goals[0].results[0].title, "调研文档写完");
  assert.equal(back.version, 1);
});


// ---- 目标状态、待办状态机、验收条款、闸门、决策、证据账本 ----

import {
  setGoalStatus, setTodoStatus, setCriterionStatus, upsertCriterion, removeCriterion,
  addGate, decideGate, removeGate, addDecision, settleDecision, removeDecision,
  addLedger, removeLedger, goalProgress, registry, contractOf, ledgerOf, criterionOf,
  needsYou, attention, todoBlockers, criterionBlockers, goalBlockers,
  GOAL_STATUSES, STATUSES, STATUS_LABEL, CHECK_STATUSES, DECISION_SCOPES,
  normalizeStatus,
} from "./model.js";

const criterion = (over = {}) => ({
  id: "c1", description: "每条结论都能指到出处", status: "unverified", note: "",
  resultId: "r1", verifiedBy: "", updatedAt: 0, ...over,
});
const gate = (over = {}) => ({
  id: "gate1", kind: "owner", title: "发布前要你看一眼", resultId: "r1", criterionId: "",
  status: "pending", note: "", decidedBy: "", decidedAt: 0, createdAt: 0, ...over,
});
const decision = (over = {}) => ({
  id: "d1", scope: "goal", kind: "write", title: "能不能改接口", note: "",
  outcome: "", decidedBy: "", at: 0, ...over,
});
const entry = (over = {}) => ({
  id: "e1", kind: "file", ref: "docs/x.md", note: "", targetType: "criterion",
  targetId: "c1", at: 0, ...over,
});

test("a goal has a state of its own", () => {
  const s = setGoalStatus(upsertGoal(emptyState(), goal()), "g1", "paused");
  assert.equal(goalOf(s, "g1").status, "paused");
  assert.equal(goalOf(s, "g1").done, false);
  const done = setGoalStatus(s, "g1", "done");
  assert.equal(goalOf(done, "g1").status, "done");
  assert.equal(goalOf(done, "g1").done, true);
  assert.deepEqual(GOAL_STATUSES, ["active", "paused", "done", "dropped"]);
});

test("the todo state machine walks the five states", () => {
  let s = upsertResult(upsertGoal(emptyState(), goal()), "g1", result());
  assert.deepEqual(STATUSES, ["todo", "doing", "blocked", "deferred", "done"]);
  for (const status of ["doing", "blocked", "deferred", "done"]) {
    s = setTodoStatus(s, "g1", "r1", status);
    assert.equal(resultOf(s, "g1", "r1").status, status);
  }
  assert.equal(setTodoStatus(s, "g1", "r1", "wat").goals[0].results[0].status, "done");
  // 旧值 / 别处的写法都吃得下，落盘仍是 doing。
  assert.equal(resultOf(setTodoStatus(s, "g1", "r1", "in_progress"), "g1", "r1").status, "doing");
  assert.equal(normalizeStatus("in_progress"), "doing");
  assert.equal(normalizeStatus("doing"), "doing");
  assert.equal(normalizeStatus("wat"), "todo");
});

test("the words match the projects panel", () => {
  assert.deepEqual(STATUS_LABEL, { todo: "待办", doing: "进行中", blocked: "受阻", deferred: "搁置", done: "已完成" });
});

test("a criterion has a fine-grained state", () => {
  let s = upsertCriterion(upsertGoal(emptyState(), goal()), "g1", criterion());
  assert.equal(criterionOf(s, "g1", "c1").status, "unverified");
  for (const status of CHECK_STATUSES) {
    s = setCriterionStatus(s, "g1", "c1", status);
    assert.equal(criterionOf(s, "g1", "c1").status, status);
  }
  assert.equal(setCriterionStatus(s, "g1", "c1", "wat").goals[0].criteria[0].status, "accepted");
  s = removeCriterion(s, "g1", "c1");
  assert.equal(criterionOf(s, "g1", "c1"), null);
});

test("work cannot be called done without evidence, without its criteria and past a gate", () => {
  const bare = goal({ results: [result()] });
  assert.deepEqual(todoBlockers(result(), bare), ["完成要填证据，或勾上「已人工验收」"]);
  const withEvidence = result({ evidence: "docs/x.md" });
  assert.deepEqual(todoBlockers(withEvidence, bare), []);
  const g = goal({ results: [withEvidence], criteria: [criterion()] });
  assert.deepEqual(todoBlockers(withEvidence, g), ["验收条款没过：每条结论都能指到出处"]);
  const accepted = goal({ results: [withEvidence], criteria: [criterion({ status: "accepted" })] });
  assert.deepEqual(todoBlockers(withEvidence, accepted), []);
  const gated = goal({
    results: [withEvidence],
    criteria: [criterion({ status: "accepted" })],
    gates: [gate()],
  });
  assert.deepEqual(todoBlockers(withEvidence, gated), ["闸门等你确认：发布前要你看一眼"]);
});

test("a criterion cannot be accepted without evidence or a human sign-off", () => {
  const g = goal({ results: [result()], criteria: [criterion()] });
  assert.deepEqual(criterionBlockers(criterion(), g), ["验收要挂证据，或勾上「已人工验收」"]);
  assert.deepEqual(criterionBlockers(criterion({ verifiedBy: "2026-12-09" }), g), []);
  const withLedger = addLedger(upsertGoal(emptyState(), g), "g1", entry());
  assert.deepEqual(criterionBlockers(criterion(), withLedger.goals[0]), []);
});

test("a goal cannot be called achieved while work, criteria or gates are open", () => {
  const g = goal({ results: [result()], criteria: [criterion()] });
  assert.deepEqual(goalBlockers(g), ["还有 1 项工作没做完", "还有 1 条验收条款没过"]);
  const done = goal({
    results: [result({ status: "done", evidence: "docs/x.md" })],
    criteria: [criterion({ status: "accepted" })],
  });
  assert.deepEqual(goalBlockers(done), []);
  const gated = { ...done, gates: [gate()] };
  assert.deepEqual(goalBlockers(gated), ["还有 1 个闸门等你确认"]);
});

test("a gate stops the work until a person lets it through", () => {
  let s = addGate(upsertGoal(emptyState(), goal()), "g1", gate());
  assert.equal(goalOf(s, "g1").gates[0].status, "pending");
  assert.equal(needsYou(s).gates.length, 1);
  assert.equal(attention(s).total, 1);
  s = decideGate(s, "g1", "gate1", "approved");
  assert.equal(goalOf(s, "g1").gates[0].status, "approved");
  assert.equal(goalOf(s, "g1").gates[0].decidedBy, "owner");
  assert.equal(needsYou(s).gates.length, 0);
  s = removeGate(s, "g1", "gate1");
  assert.equal(goalOf(s, "g1").gates.length, 0);
});

test("a decision keeps its scope until it is settled", () => {
  let s = addDecision(upsertGoal(emptyState(), goal()), "g1", decision());
  assert.equal(goalOf(s, "g1").decisions[0].scope, "goal");
  assert.equal(needsYou(s).decisions.length, 1);
  s = settleDecision(s, "g1", "d1", "approve");
  assert.equal(goalOf(s, "g1").decisions[0].outcome, "approve");
  assert.equal(needsYou(s).decisions.length, 0);
  s = removeDecision(s, "g1", "d1");
  assert.equal(goalOf(s, "g1").decisions.length, 0);
  assert.deepEqual(DECISION_SCOPES, ["action", "lane", "goal", "project", "global"]);
});

test("the ledger keeps the evidence of one target and drops what is removed", () => {
  let s = addLedger(upsertGoal(emptyState(), goal()), "g1", entry());
  assert.equal(ledgerOf(goalOf(s, "g1"), { type: "criterion", id: "c1" }).length, 1);
  assert.equal(ledgerOf(goalOf(s, "g1"), { type: "criterion", id: "c2" }).length, 0);
  assert.equal(ledgerOf(goalOf(s, "g1")).length, 1);
  s = removeLedger(s, "g1", "e1");
  assert.equal(ledgerOf(goalOf(s, "g1")).length, 0);
});

test("the registry shows every goal in one table", () => {
  const s = upsertResult(upsertGoal(emptyState(), goal()), "g1", result({ status: "done" }));
  const rows = registry(s);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].todos, 1);
  assert.equal(rows[0].done, 1);
  assert.equal(rows[0].pending, 0);
});

test("the contract binds every criterion to a work item", () => {
  const s = upsertCriterion(upsertResult(upsertGoal(emptyState(), goal()), "g1", result()), "g1", criterion());
  const contract = contractOf(goalOf(s, "g1"));
  assert.equal(contract.criteria.length, 1);
  assert.equal(contract.criteria[0].bound.title, "调研文档写完");
  assert.equal(goalProgress(goalOf(s, "g1")).criteria, 1);
});

test("an old file without the new fields still reads", () => {
  const old = JSON.stringify({ goals: [{ id: "g1", title: "老目标", results: [{ id: "r1", title: "老工作项", status: "done" }] }] });
  const s = parseState(old);
  assert.equal(s.goals[0].status, "active");
  assert.deepEqual(s.goals[0].criteria, []);
  assert.deepEqual(s.goals[0].gates, []);
  assert.deepEqual(s.goals[0].decisions, []);
  assert.deepEqual(s.goals[0].ledger, []);
  assert.equal(s.goals[0].results[0].status, "done");
});
