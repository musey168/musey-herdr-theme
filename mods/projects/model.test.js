// The rules of a project and its requirement list, under plain Node:
// node --test mods/projects/
import test from "node:test";
import assert from "node:assert/strict";
import {
  STATUSES, STATUS_LABEL, MARK, CYCLE, PRIORITIES, PRIORITY_LABEL, COLORS,
  nextStatus, normalizeStatus, normalizePriority, statusLabel, priorityLabel,
  requirementProblem, projectProblem, makeRequirement, makeProject, makeDispatch,
  makeSnapshot, dispatchPrompt, dispatchWords, parseDispatch, parseProject,
  filterRequirements, countByStatus, moveRequirement, updateRequirement,
  archiveRequirement, restoreRequirement, ago, tilde,
  parsePlan, planFromLog, planState, planProgress, syncStatus,
  piTodosFromLog, planFromAnyLog, piDirName,
} from "./model.js";

test("a requirement needs a title", () => {
  assert.equal(requirementProblem(""), "写个标题");
  assert.equal(requirementProblem("   "), "写个标题");
  assert.equal(requirementProblem("写点东西"), null);
  assert.equal(requirementProblem("x".repeat(81)), "标题控制在 80 个字符以内");
});

test("a project needs a name and a folder", () => {
  assert.equal(projectProblem({ name: "", path: "/tmp" }), "写个项目名");
  assert.equal(projectProblem({ name: "A", path: "" }), "选一个目录");
  assert.equal(projectProblem({ name: "A", path: "/tmp" }), null);
  assert.equal(projectProblem({ name: "A", path: "/tmp" }, [{ name: "a" }]), "已经有叫「A」的项目了");
});

test("the five states are 待办 进行中 受阻 待验收 已完成", () => {
  assert.deepEqual(STATUSES, ["todo", "in_progress", "blocked", "review", "done"]);
  assert.equal(statusLabel("in_progress"), "进行中");
  assert.equal(statusLabel("blocked"), "受阻");
  assert.equal(statusLabel("review"), "待验收");
  assert.equal(statusLabel("done"), "已完成");
  assert.equal(statusLabel("todo"), "待办");
});

test("the words match the goals panel", () => {
  // 同一件事两套词，人在两个面板之间切会以为看的是两个系统。
  assert.deepEqual(STATUS_LABEL, { todo: "待办", in_progress: "进行中", blocked: "受阻", review: "待验收", done: "已完成" });
});

test("every state has its own mark", () => {
  for (const s of STATUSES) assert.ok(MARK[s], `${s} 缺图标`);
  assert.equal(MARK.done, "✓");
});

test("an unknown state reads as 待办, and the new ones are understood", () => {
  assert.equal(normalizeStatus("wat"), "todo");
  assert.equal(normalizeStatus("In_Progress"), "in_progress");
  assert.equal(normalizeStatus("completed"), "done");
  assert.equal(normalizeStatus("blocked"), "blocked");
  assert.equal(normalizeStatus("in_review"), "review");
  assert.equal(normalizeStatus(undefined), "todo");
});

test("clicking the state cycles the four everyday ones and never lands on 受阻", () => {
  assert.deepEqual(CYCLE, ["todo", "in_progress", "review", "done"]);
  assert.equal(nextStatus("todo"), "in_progress");
  assert.equal(nextStatus("in_progress"), "review");
  assert.equal(nextStatus("review"), "done");
  assert.equal(nextStatus("done"), "todo");
  assert.equal(nextStatus("blocked"), "todo");
  assert.ok(!CYCLE.includes("blocked"));
});

test("priority reads low, normal, high or urgent", () => {
  assert.deepEqual(PRIORITIES, ["low", "normal", "high", "urgent"]);
  assert.equal(normalizePriority("wat"), "normal");
  assert.equal(normalizePriority("urgent"), "urgent");
  assert.equal(normalizePriority("P1"), "high");
  assert.equal(priorityLabel("urgent"), "紧急");
  assert.equal(PRIORITY_LABEL.normal, "中");
});

test("there are colours to mark a project with", () => {
  assert.ok(COLORS.length >= 5);
  for (const c of COLORS) assert.match(c, /^#[0-9a-f]{6}$/i);
});

test("a new requirement keeps what it was given", () => {
  const r = makeRequirement({
    title: "  加登录  ", description: " 邮箱登录 ", status: "done", priority: "high", snapshot: " 快照 ",
  }, "2026-12-09T00:00:00.000Z");
  assert.equal(r.title, "加登录");
  assert.equal(r.description, "邮箱登录");
  assert.equal(r.status, "done");
  assert.equal(r.priority, "high");
  assert.equal(r.snapshot, "快照");
  assert.equal(r.dispatch, null);
  assert.equal(r.archivedAt, null);
  assert.equal(r.createdAt, "2026-12-09T00:00:00.000Z");
  assert.equal(r.updatedAt, r.createdAt);
  assert.ok(r.id.startsWith("r-"));
});

test("a new project starts with an empty list and a colour", () => {
  const p = makeProject({ name: " Musey ", path: "/tmp/x", description: " 工作台 ", color: "#2f9e6e" },
    "2026-12-09T00:00:00.000Z");
  assert.equal(p.name, "Musey");
  assert.equal(p.path, "/tmp/x");
  assert.equal(p.description, "工作台");
  assert.equal(p.color, "#2f9e6e");
  assert.deepEqual(p.requirements, []);
  assert.equal(p.lastOpenedAt, null);
  assert.equal(p.archivedAt, null);
});

test("a project file read back keeps its requirements", () => {
  const p = parseProject(JSON.stringify({
    id: "p-1", name: "A", path: "/tmp", color: "#d9534f", requirements: [
      {
        id: "r-1", title: "一条", description: "说明", status: "review", priority: "urgent",
        snapshot: "快照", createdAt: "a", updatedAt: "b",
        dispatch: { address: "t6d", title: "终端", at: "c", received: true },
      },
      { id: "r-2", title: "", status: "todo" },
    ],
  }));
  assert.equal(p.requirements.length, 1);
  assert.equal(p.requirements[0].status, "review");
  assert.equal(p.requirements[0].priority, "urgent");
  assert.equal(p.requirements[0].snapshot, "快照");
  assert.equal(p.requirements[0].dispatch.address, "t6d");
  assert.equal(p.requirements[0].dispatch.received, true);
  assert.equal(p.color, "#d9534f");
});

test("a broken project file gives nothing instead of half a project", () => {
  assert.equal(parseProject("{not json"), null);
  assert.equal(parseProject("{}"), null);
  assert.equal(parseProject(JSON.stringify({ id: "p-1" })), null);
});

test("a dispatch mark read back needs an address, and drops what is broken", () => {
  assert.equal(parseDispatch(null), null);
  assert.equal(parseDispatch({}), null);
  const d = parseDispatch({ address: "t1", at: "x" });
  assert.equal(d.address, "t1");
  assert.equal(d.received, false);
  assert.equal(d.done, false);
});

test("the filter keeps the wanted state, urgency and words", () => {
  const list = [
    { id: "1", title: "加登录", description: "邮箱", status: "todo", priority: "high" },
    { id: "2", title: "改首页", description: "", status: "done", priority: "low" },
    { id: "3", title: "登录页", description: "", status: "in_progress", priority: "normal" },
  ];
  assert.deepEqual(filterRequirements(list, { status: "all" }).map((r) => r.id), ["1", "2", "3"]);
  assert.deepEqual(filterRequirements(list, { status: "done" }).map((r) => r.id), ["2"]);
  assert.deepEqual(filterRequirements(list, { status: "all", query: "登录" }).map((r) => r.id), ["1", "3"]);
  assert.deepEqual(filterRequirements(list, { status: "all", query: "邮箱" }).map((r) => r.id), ["1"]);
  assert.deepEqual(filterRequirements(list, { status: "todo", query: "登录" }).map((r) => r.id), ["1"]);
  assert.deepEqual(filterRequirements(list, { status: "all", priority: "high" }).map((r) => r.id), ["1"]);
  assert.deepEqual(filterRequirements(list, { status: "all", priority: "urgent" }).map((r) => r.id), []);
});

test("archived requirements are out of the way, and can be asked for", () => {
  const list = [
    { id: "1", title: "在做的", status: "todo" },
    { id: "2", title: "收起来的", status: "done", archivedAt: "2026-12-09T00:00:00.000Z" },
  ];
  assert.deepEqual(filterRequirements(list, { status: "all" }).map((r) => r.id), ["1"]);
  assert.deepEqual(filterRequirements(list, { status: "all", archived: true }).map((r) => r.id), ["2"]);
  assert.deepEqual(countByStatus(list), { all: 1, todo: 1, in_progress: 0, blocked: 0, review: 0, done: 0 });
});

test("the counts say how many sit in each state", () => {
  const list = [
    { id: "1", status: "todo" },
    { id: "2", status: "done" },
    { id: "3", status: "done" },
    { id: "4", status: "blocked" },
    { id: "5", status: "review" },
  ];
  assert.deepEqual(countByStatus(list),
    { all: 5, todo: 1, in_progress: 0, blocked: 1, review: 1, done: 2 });
});

test("a requirement moves one place up or down", () => {
  const list = [{ id: "1" }, { id: "2" }, { id: "3" }];
  assert.deepEqual(moveRequirement(list, "2", -1).map((r) => r.id), ["2", "1", "3"]);
  assert.deepEqual(moveRequirement(list, "2", 1).map((r) => r.id), ["1", "3", "2"]);
  assert.deepEqual(moveRequirement(list, "1", -1).map((r) => r.id), ["1", "2", "3"]);
  assert.deepEqual(moveRequirement(list, "3", 1).map((r) => r.id), ["1", "2", "3"]);
});

test("an edit keeps the id and the creation time", () => {
  const list = [{ id: "1", title: "旧", createdAt: "a", updatedAt: "b" }];
  const out = updateRequirement(list, "1", { title: "新", status: "done" }, "c");
  assert.equal(out[0].title, "新");
  assert.equal(out[0].status, "done");
  assert.equal(out[0].id, "1");
  assert.equal(out[0].createdAt, "a");
  assert.equal(out[0].updatedAt, "c");
});

test("a requirement is archived, not deleted, and can come back", () => {
  const list = [{ id: "1", title: "留着的" }];
  const archived = archiveRequirement(list, "1", "2026-12-09T00:00:00.000Z");
  assert.equal(archived[0].archivedAt, "2026-12-09T00:00:00.000Z");
  assert.equal(archived.length, 1);
  assert.equal(restoreRequirement(archived, "1")[0].archivedAt, null);
});

test("the last opening time reads in words", () => {
  const now = Date.parse("2026-12-09T12:00:00.000Z");
  assert.equal(ago(null, now), "还没打开过");
  assert.equal(ago("2026-12-09T11:59:30.000Z", now), "刚刚");
  assert.equal(ago("2026-12-09T11:30:00.000Z", now), "30 分钟前");
  assert.equal(ago("2026-12-09T09:00:00.000Z", now), "3 小时前");
  assert.equal(ago("2026-12-08T12:00:00.000Z", now), "昨天");
});

test("a path under the home folder is shown short", () => {
  assert.equal(tilde("/Users/me/work", "/Users/me"), "~/work");
  assert.equal(tilde("/opt/work", "/Users/me"), "/opt/work");
});

test("the snapshot holds the project and the requirement together", () => {
  const snap = makeSnapshot(
    { name: "Musey", path: "/tmp/x", description: "工作台" },
    { title: "加登录", description: "邮箱登录", priority: "high" });
  assert.match(snap, /项目：Musey/);
  assert.match(snap, /路径：\/tmp\/x/);
  assert.match(snap, /需求：加登录/);
  assert.match(snap, /邮箱登录/);
  assert.match(snap, /优先级：高/);
});

test("the text handed to the terminal says where the requirement comes from", () => {
  const project = { name: "Musey", path: "/tmp/x" };
  const r = { id: "r-1", title: "加登录", description: "邮箱登录" };
  const text = dispatchPrompt(project, r);
  assert.match(text, /需求清单 · Musey/);
  assert.match(text, /加登录/);
  assert.match(text, /邮箱登录/);
  // The id is in the text on purpose: the panel looks for it in the agent's log.
  assert.match(text, /r-1/);
});

test("the words of a handover say where it went", () => {
  const d = makeDispatch({ address: "t6d", title: "干活的终端" }, "2026-12-09T00:00:00.000Z");
  assert.match(dispatchWords(d), /已派工/);
  assert.match(dispatchWords(d), /干活的终端/);
  assert.match(dispatchWords({ ...d, received: true }), /正在做/);
  assert.match(dispatchWords({ ...d, done: true }), /已完成/);
  assert.equal(dispatchWords(null), null);
});

test("the plan an agent wrote is read out of its log", () => {
  const line = JSON.stringify({
    timestamp: "2026-12-09T10:51:11.001Z",
    type: "response_item",
    payload: {
      type: "function_call", name: "update_plan",
      arguments: JSON.stringify({ plan: { item: [
        { step: "第一步", status: "completed" },
        { step: "第二步", status: "in_progress" },
      ] } }),
    },
  });
  const plan = planFromLog(line);
  assert.equal(plan.steps.length, 2);
  assert.equal(plan.steps[0].step, "第一步");
  assert.equal(plan.steps[1].status, "in_progress");
  assert.equal(plan.at, "2026-12-09T10:51:11.001Z");
  assert.equal(planFromLog("not json"), null);
});

test("a plan in another shape is still read", () => {
  const plan = parsePlan({ plan: [{ step: "直接写", status: "done" }] });
  assert.equal(plan.steps[0].step, "直接写");
  assert.equal(plan.steps[0].status, "completed");
  assert.equal(parsePlan("nonsense"), null);
});

test("the plan says how far the work got", () => {
  const plan = { steps: [
    { step: "a", status: "completed" },
    { step: "b", status: "in_progress" },
  ] };
  assert.equal(planState(plan), "in_progress");
  assert.equal(planState({ steps: [{ step: "a", status: "completed" }] }), "review");
  assert.equal(planState(null), null);
  assert.deepEqual(planProgress(plan), { done: 1, total: 2 });
});

test("the agent's plan moves the requirement on, and only on", () => {
  const working = { steps: [{ step: "a", status: "in_progress" }], at: "2026-12-09T11:00:00.000Z" };
  const finished = { steps: [{ step: "a", status: "completed" }], at: "2026-12-09T11:00:00.000Z" };
  assert.equal(syncStatus("todo", working), "in_progress");
  assert.equal(syncStatus("todo", finished), "review");
  assert.equal(syncStatus("in_progress", finished), "review");
  // Never backwards.
  assert.equal(syncStatus("review", working), "review");
  assert.equal(syncStatus("done", working), "done");
  // A blocked requirement waits for the person.
  assert.equal(syncStatus("blocked", working), "blocked");
  // A plan from before the handover says nothing about this requirement.
  assert.equal(syncStatus("todo", working, "2026-12-09T12:00:00.000Z"), "todo");
  assert.equal(syncStatus("todo", working, "2026-12-09T10:00:00.000Z"), "in_progress");
  // No plan, no change.
  assert.equal(syncStatus("todo", null), "todo");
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

test("a pi session's todo list moves a requirement on, like codex's plan", () => {
  const log = [
    piCall({ action: "create", tasks: [{ subject: "写测试" }, { subject: "改面板" }] }),
    piState([
      { id: 1, subject: "写测试", status: "completed" },
      { id: 2, subject: "改面板", status: "in_progress" },
    ]),
  ].join("\n");
  const plan = planFromAnyLog(log);
  assert.deepEqual(plan.steps, [
    { step: "写测试", status: "completed" },
    { step: "改面板", status: "in_progress" },
  ]);
  assert.equal(planState(plan), "in_progress");
  assert.equal(syncStatus("todo", plan), "in_progress");
});

test("a pi list with every step done asks for a look", () => {
  const log = piState([{ id: 1, subject: "写测试", status: "completed" }]);
  assert.equal(planState(piTodosFromLog(log)), "review");
  assert.equal(syncStatus("in_progress", planFromAnyLog(log)), "review");
});

test("the fresher of a codex plan and a pi list wins", () => {
  const codex = JSON.stringify({
    type: "response_item", timestamp: "2026-12-09T11:00:00.000Z",
    payload: { type: "function_call", name: "update_plan", arguments: JSON.stringify({ plan: [{ step: "旧", status: "pending" }] }) },
  });
  const pi = piState([{ id: 1, subject: "新", status: "in_progress" }], "2026-12-09T12:00:00.000Z");
  assert.deepEqual(planFromAnyLog([codex, pi].join("\n")).steps, [{ step: "新", status: "in_progress" }]);
  assert.deepEqual(planFromAnyLog([pi, codex].join("\n")).steps, [{ step: "新", status: "in_progress" }]);
});

test("a log with no plan from either agent has none", () => {
  assert.equal(planFromAnyLog('{"type":"session","id":"x"}'), null);
});

test("the folder pi keeps a working folder's sessions in", () => {
  assert.equal(piDirName("/Users/csb/Desktop/musey-herdr-theme"), "--Users-csb-Desktop-musey-herdr-theme--");
});

test("a broken pi line is skipped instead of throwing", () => {
  const log = [
    '{"type":"custom","customType":"rpiv-todo-state","data":{"tasks":',
    piState([{ id: 1, subject: "写测试", status: "in_progress" }]),
  ].join("\n");
  assert.deepEqual(piTodosFromLog(log).steps, [{ step: "写测试", status: "in_progress" }]);
});
