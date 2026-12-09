// The plan parsing and matching the panel does, under plain Node: node --test mods/todo/
import test from "node:test";
import assert from "node:assert/strict";
import { parsePlan, planFromLog, pickThread, sameSteps, nudgeMessage, shownPlan, editedPlan, editedText, parseLedger, parseTodo, isOpenStatus, groupLedger, piTodosFromLog, piDirName, piFirstUser, piSessionName } from "./model.js";

const line = (args, explanation) => JSON.stringify({
  timestamp: "2026-12-09T09:32:04.136Z",
  type: "response_item",
  payload: { type: "function_call", name: "update_plan", arguments: JSON.stringify(args) },
});

test("parses the plan as an array of steps", () => {
  const plan = parsePlan({ plan: [{ step: "先做 A", status: "completed" }, { step: "再做 B", status: "pending" }] });
  assert.deepEqual(plan.steps, [
    { step: "先做 A", status: "completed" },
    { step: "再做 B", status: "pending" },
  ]);
  assert.equal(plan.explanation, "");
});

test("parses the plan when the list sits under item", () => {
  const plan = parsePlan({ plan: { item: [{ step: "关掉服务", status: "in_progress" }] } });
  assert.deepEqual(plan.steps, [{ step: "关掉服务", status: "in_progress" }]);
});

test("reads the step text under any of the keys codex used", () => {
  assert.deepEqual(parsePlan({ plan: [{ content: "按内容写", status: "pending" }] }).steps,
    [{ step: "按内容写", status: "pending" }]);
  assert.deepEqual(parsePlan({ plan: [{ description: "按描述写", label: "标签", status: "pending" }] }).steps,
    [{ step: "按描述写", status: "pending" }]);
});

test("reads both spellings of the running status", () => {
  assert.equal(parsePlan({ plan: [{ step: "A", status: "in_progress" }] }).steps[0].status, "in_progress");
  assert.equal(parsePlan({ plan: [{ step: "A", status: "inProgress" }] }).steps[0].status, "in_progress");
  assert.equal(parsePlan({ plan: [{ step: "A", status: "done" }] }).steps[0].status, "completed");
  assert.equal(parsePlan({ plan: [{ step: "A" }] }).steps[0].status, "pending");
});

test("gives up on a broken plan instead of throwing", () => {
  assert.equal(parsePlan("{not json"), null);
  assert.equal(parsePlan({ nothing: true }), null);
  assert.deepEqual(parsePlan({ plan: [{ status: "pending" }] }).steps, []);
});

test("keeps the explanation the agent wrote", () => {
  const plan = parsePlan({ explanation: "先修引擎", plan: [{ step: "A", status: "pending" }] });
  assert.equal(plan.explanation, "先修引擎");
});

test("the last plan in a log wins", () => {
  const log = [
    line({ plan: [{ step: "旧的一步", status: "pending" }] }),
    line({ plan: [{ step: "新的一步", status: "in_progress" }] }),
  ].join("\n");
  const plan = planFromLog(log);
  assert.deepEqual(plan.steps, [{ step: "新的一步", status: "in_progress" }]);
  assert.equal(plan.seq, 2);
});

test("a half written record does not lose the plan before it", () => {
  const log = [
    line({ plan: [{ step: "写了一半", status: "in_progress" }] }),
    '{"type":"response_item","payload":{"name":"update_plan","arguments":"{\\"plan\\":[{\\"step\\"',
  ].join("\n");
  const plan = planFromLog(log);
  assert.deepEqual(plan.steps, [{ step: "写了一半", status: "in_progress" }]);
});

test("a line that only mentions update_plan is not a plan", () => {
  const log = JSON.stringify({ type: "session_meta", payload: { base_instructions: { text: "use update_plan" } } });
  assert.equal(planFromLog(log), null);
});

test("finds the thread of the terminal by its task", () => {
  const rows = [
    { id: "old", rollout_path: "/a", cwd: "/work", title: "别的任务", first_user_message: "别的任务", updated_at: 9 },
    { id: "new", rollout_path: "/b", cwd: "/work", title: "写文档", first_user_message: "写文档", updated_at: 5 },
  ];
  assert.equal(pickThread(rows, { task: "写文档", cwd: "/work" }).id, "new");
});

test("does not guess a thread when nothing names the session", () => {
  const rows = [
    { id: "old", rollout_path: "/a", cwd: "/work", title: "一", first_user_message: "一", updated_at: 9 },
    { id: "new", rollout_path: "/b", cwd: "/work", title: "二", first_user_message: "二", updated_at: 5 },
  ];
  assert.equal(pickThread(rows, { task: "", cwd: "/work" }), null);
  assert.equal(pickThread(rows, { task: "没有这个任务", cwd: "/work" }), null);
});

test("ignores archived threads and threads without a log", () => {
  const rows = [
    { id: "gone", rollout_path: "", cwd: "/work", updated_at: 9 },
    { id: "archived", rollout_path: "/b", cwd: "/work", archived: 1, updated_at: 9 },
  ];
  assert.equal(pickThread(rows, { cwd: "/work" }), null);
});

test("says whether the thread was named by the task", () => {
  const rows = [
    { id: "one", rollout_path: "/a", cwd: "/work", title: "写文档", first_user_message: "写文档", updated_at: 9 },
    { id: "two", rollout_path: "/b", cwd: "/work", title: "别的", first_user_message: "别的", updated_at: 5 },
  ];
  assert.equal(pickThread(rows, { task: "写文档", cwd: "/work" }).matched, "exact");
});

test("the session id on the screen names the thread", () => {
  const rows = [
    { id: "aaa", rollout_path: "/a", cwd: "/work", updated_at: 9 },
    { id: "bbb", rollout_path: "/b", cwd: "/work", updated_at: 5 },
  ];
  const found = pickThread(rows, { task: "", cwd: "/work", ids: ["bbb"] });
  assert.equal(found.id, "bbb");
  assert.equal(found.matched, "exact");
});

test("the session the program holds open names the thread", () => {
  const rows = [
    { id: "aaa", rollout_path: "/a", cwd: "/work", updated_at: 9 },
    { id: "bbb", rollout_path: "/b", cwd: "/other", updated_at: 5 },
  ];
  const found = pickThread(rows, { task: "", cwd: "/work", sessionId: "bbb" });
  assert.equal(found.id, "bbb");
  assert.equal(found.matched, "exact");
});

test("two plans are the same when their steps and states match", () => {
  const one = [{ step: "A", status: "pending" }];
  assert.equal(sameSteps(one, [{ step: "A", status: "pending" }]), true);
  assert.equal(sameSteps(one, [{ step: "A", status: "completed" }]), false);
  assert.equal(sameSteps(one, [{ step: "B", status: "pending" }]), false);
  assert.equal(sameSteps(one, []), false);
});

test("the nudge tells the agent to write the plan back", () => {
  const text = nudgeMessage([{ step: "先做 A", status: "in_progress" }, { step: "再做 B", status: "pending" }]);
  assert.match(text, /update_plan/);
  assert.match(text, /1\. ◐ 先做 A/);
  assert.match(text, /2\. ○ 再做 B/);
});

test("the panel shows the human's edit until the agent catches up", () => {
  const agent = { steps: [{ step: "A", status: "pending" }], seq: 3 };
  const overlay = { steps: [{ step: "A", status: "completed" }], baseSeq: 3 };
  const shown = shownPlan(agent, overlay);
  assert.equal(shown.pending, true);
  assert.deepEqual(shown.steps, [{ step: "A", status: "completed" }]);
  assert.equal(shown.conflict, false);
});

test("a plan the agent wrote after the edit is a conflict", () => {
  const agent = { steps: [{ step: "A", status: "pending" }, { step: "B", status: "pending" }], seq: 4 };
  const overlay = { steps: [{ step: "A", status: "completed" }], baseSeq: 3 };
  const shown = shownPlan(agent, overlay);
  assert.equal(shown.conflict, true);
  // The agent's plan is the fresher truth, so the panel shows it, not the edit.
  assert.deepEqual(shown.steps, agent.steps);
  const caught = { steps: [{ step: "A", status: "completed" }], seq: 4 };
  assert.equal(shownPlan(caught, overlay).conflict, false);
});

test("without an edit the panel shows the agent's plan", () => {
  const agent = { steps: [{ step: "A", status: "pending" }], seq: 1 };
  const shown = shownPlan(agent, null);
  assert.equal(shown.pending, false);
  assert.deepEqual(shown.steps, [{ step: "A", status: "pending" }]);
});

test("one edit changes one step", () => {
  const steps = [{ step: "A", status: "pending" }, { step: "B", status: "pending" }];
  assert.deepEqual(editedPlan(steps, 1, "completed"), [
    { step: "A", status: "pending" },
    { step: "B", status: "completed" },
  ]);
});

test("one edit changes the wording of a step", () => {
  const steps = [{ step: "A", status: "in_progress" }, { step: "B", status: "pending" }];
  assert.deepEqual(editedText(steps, 0, "A 改写"), [
    { step: "A 改写", status: "in_progress" },
    { step: "B", status: "pending" },
  ]);
});

test("a status that says the work is not finished is open", () => {
  assert.equal(isOpenStatus("进行中"), true);
  assert.equal(isOpenStatus("待做"), true);
  assert.equal(isOpenStatus("待派工"), true);
  assert.equal(isOpenStatus("待你确认"), true);
  assert.equal(isOpenStatus("部分完成"), true);
  assert.equal(isOpenStatus("**重做**（见 E12）"), true);
  assert.equal(isOpenStatus("已定，进行中"), true);
  assert.equal(isOpenStatus("已完成"), false);
  assert.equal(isOpenStatus("已完成（接线）/ 功能待补全"), true);
  assert.equal(isOpenStatus("已作废"), false);
  assert.equal(isOpenStatus("保留"), false);
});

const LEDGER = `# 需求台账

## E. 界面与布局

| # | 需求 | 状态 | 说明 |
| --- | --- | --- | --- |
| E3 | 布局对齐 | 进行中 | t6h |
| E8 | 右侧加 TODO 列表块 | 已完成 | 端到端验收通过 |
| E13 | 待办按钮移到左侧 | 待做 | 与 E12 一起做 |

## I. 系统性问题

| # | 问题 | 状态 | 说明 |
| --- | --- | --- | --- |
| I9 | 面板读不到项目账 | 待做 | 要补一条数据源 |
`;

test("the ledger's open rows are read and the finished ones are not", () => {
  const items = parseLedger(LEDGER);
  assert.deepEqual(items.map((i) => i.id), ["E3", "E13", "I9"]);
  assert.deepEqual(items.map((i) => i.status), ["进行中", "待做", "待做"]);
});

test("a ledger item knows its section, its title and its line", () => {
  const [first, second] = parseLedger(LEDGER);
  assert.equal(first.section, "E. 界面与布局");
  assert.equal(first.title, "布局对齐");
  assert.equal(first.note, "t6h");
  assert.equal(first.line, 7);
  assert.equal(second.section, "E. 界面与布局");
});

test("the header row and the rule row are not items", () => {
  const items = parseLedger(LEDGER);
  assert.equal(items.some((i) => i.id === "#" || i.id.startsWith("-")), false);
});

test("the checklist's unchecked items are read and the checked ones are not", () => {
  const items = parseTodo(`# TODO

## 进行中

- [ ] 面板读项目账
- [x] 已经做完的事

## 待做

- [ ] 收尾汉化
`);
  assert.deepEqual(items.map((i) => i.title), ["面板读项目账", "收尾汉化"]);
  assert.deepEqual(items.map((i) => i.section), ["进行中", "待做"]);
  assert.equal(items[0].status, "进行中");
  assert.equal(items[1].status, "待做");
});

test("a wrapped checklist item is one item", () => {
  const items = parseTodo(`- [ ] 两份调研只做了学习整理，结论分别在
      docs/thinkrail-调研.md 与 docs/herdr-生态调研.md
- [ ] 下一条
`);
  assert.equal(items.length, 2);
  assert.match(items[0].title, /docs\/herdr-生态调研\.md/);
  assert.equal(items[1].title, "下一条");
});

test("the items are grouped by the section they come from", () => {
  const items = parseLedger(LEDGER).map((i) => ({ ...i, file: "docs/需求台账.md" }));
  const groups = groupLedger(items);
  assert.deepEqual(groups.map((g) => g.section), ["E. 界面与布局", "I. 系统性问题"]);
  assert.deepEqual(groups.map((g) => g.items.length), [2, 1]);
});

// ---- pi sessions ----

const piCall = (args, at = "2026-12-09T12:00:00.000Z") => JSON.stringify({
  type: "message", timestamp: at,
  message: { role: "assistant", content: [{ type: "toolCall", id: "c1", name: "todo", arguments: args }] },
});
const piState = (tasks, at = "2026-12-09T12:00:01.000Z") => JSON.stringify({
  type: "custom", customType: "rpiv-todo-state", timestamp: at,
  data: { action: "update", params: {}, tasks, nextId: tasks.length + 1 },
});

test("pi's todo state entry is the list", () => {
  const log = [
    piCall({ action: "create", tasks: [{ subject: "先做 A" }, { subject: "再做 B" }] }),
    piState([
      { id: 1, subject: "先做 A", status: "completed" },
      { id: 2, subject: "再做 B", status: "in_progress" },
    ]),
  ].join("\n");
  const todos = piTodosFromLog(log);
  assert.deepEqual(todos.steps, [
    { step: "先做 A", status: "completed" },
    { step: "再做 B", status: "in_progress" },
  ]);
  assert.equal(todos.at, "2026-12-09T12:00:01.000Z");
});

test("without a state entry the todo calls are replayed", () => {
  const log = [
    piCall({ action: "create", tasks: [{ subject: "先做 A" }, { subject: "再做 B" }] }),
    piCall({ action: "update", id: 1, status: "completed" }),
    piCall({ action: "update", id: 2, status: "in_progress" }),
  ].join("\n");
  assert.deepEqual(piTodosFromLog(log).steps, [
    { step: "先做 A", status: "completed" },
    { step: "再做 B", status: "in_progress" },
  ]);
});

test("a deleted pi task leaves the list and a cleared one empties it", () => {
  const log = [
    piCall({ action: "create", tasks: [{ subject: "A" }, { subject: "B" }] }),
    piCall({ action: "delete", id: 1 }),
  ].join("\n");
  assert.deepEqual(piTodosFromLog(log).steps, [{ step: "B", status: "pending" }]);
  assert.equal(piTodosFromLog([log, piCall({ action: "clear" })].join("\n")), null);
});

test("a broken pi line does not hide the list", () => {
  const log = [
    piCall({ action: "create", tasks: [{ subject: "A" }] }),
    '{"type":"custom","customType":"rpiv-todo-state","data":{"tasks":',
    piState([{ id: 1, subject: "A", status: "completed" }]),
  ].join("\n");
  assert.deepEqual(piTodosFromLog(log).steps, [{ step: "A", status: "completed" }]);
});

test("a log with no todo at all has no list", () => {
  assert.equal(piTodosFromLog('{"type":"session","id":"x"}'), null);
  assert.equal(piTodosFromLog(""), null);
});

test("the folder pi keeps a working folder's sessions in", () => {
  assert.equal(piDirName("/Users/csb/Desktop/musey-herdr-theme"), "--Users-csb-Desktop-musey-herdr-theme--");
});

test("the first thing the person said names the session", () => {
  const log = JSON.stringify({
    type: "message", timestamp: "2026-12-09T12:00:00.000Z",
    message: { role: "user", content: [{ type: "text", text: "按任务书执行" }] },
  });
  assert.equal(piFirstUser(log), "按任务书执行");
  assert.equal(piFirstUser(""), "");
});

test("the name pi gave the session is read", () => {
  const log = JSON.stringify({ type: "session_info", name: "w12-pi-events" });
  assert.equal(piSessionName(log), "w12-pi-events");
  assert.equal(piSessionName(""), "");
});

test("the nudge names the tool the agent writes its plan back with", () => {
  assert.match(nudgeMessage([{ step: "A", status: "pending" }]), /update_plan/);
  assert.match(nudgeMessage([{ step: "A", status: "pending" }], "todo"), /请用 todo 同步/);
});
