import assert from "node:assert/strict";
import test from "node:test";
import { routineInputSchema } from "@shared/bots/routines/contracts";
import { validateRoutineSchedule } from "@shared/bots/routines/schedule";
import { ROUTINE_TEMPLATES } from "@shared/bots/routines/templates";
import { applyRoutineTemplate, newRoutineDraft, routineDraft, routineInputFromDraft, routineTriggerFromDraft } from "@/components/app/logic/routineEditor";
import { parseConnectorToolArgs } from "@/components/app/logic/connectorPollDraft";
import { routineEditorSteps, routineStepReachable } from "@/components/app/logic/routineEditorSteps";
import { routineActivityPhrases, routineNextRunText } from "@/components/app/logic/routineListText";
import { routineChainSources } from "@/components/app/logic/routineTriggerSources";
import type { Routine, RoutineInput } from "@shared/types/bots/routines.types";

const now = new Date("2026-11-15T12:00:00.000Z");
const noNames = (): string | null => null;
const CONNECTOR_ID = "0b6f4c1e-7c1a-4d7e-9a43-6a2b1f3c9d10";

function saved(input: RoutineInput, id: string): Routine {
  return { ...input, id, nextRunAt: null, threadId: null, createdAt: now.toISOString(), updatedAt: now.toISOString() };
}

test("every routine template saves as a valid routine", () => {
  for (const template of ROUTINE_TEMPLATES) {
    const draft = applyRoutineTemplate({ ...newRoutineDraft("app", now), timezone: "Europe/London" }, template);
    const input = routineInputFromDraft(draft, "ada", now);
    assert.ok(routineInputSchema.safeParse(input).success, template.id);
    assert.doesNotThrow(() => validateRoutineSchedule(input.schedule, input.timezone), template.id);
    assert.equal(input.workspaceId, "app");
  }
});

test("a one-off template keeps the draft's future date instead of its placeholder", () => {
  const once = ROUTINE_TEMPLATES.find((template) => template.schedule.kind === "once");
  assert.ok(once);
  const draft = applyRoutineTemplate(newRoutineDraft("app", now), once);
  assert.equal(draft.kind, "once");
  assert.notEqual(draft.date, "2026-01-01");
  assert.equal(routineInputFromDraft(draft, "ada", now).missedPolicy, "run-once");
});

test("editing an interval routine keeps its anchor, and a new interval starts now", () => {
  const draft = { ...newRoutineDraft("app", now), kind: "interval" as const, amount: 2, unit: "hours" as const };
  assert.deepEqual(routineInputFromDraft(draft, "ada", now).schedule, { kind: "interval", amount: 2, unit: "hours", anchorAt: now.toISOString() });
  const stored = { ...saved(routineInputFromDraft(draft, "ada", now), "r1"),
    schedule: { kind: "interval" as const, amount: 2, unit: "hours" as const, anchorAt: "2026-11-01T10:00:00.000Z" } };
  const later = new Date("2026-11-20T00:00:00.000Z");
  assert.deepEqual(routineInputFromDraft(routineDraft(stored, later), "ada", later).schedule, stored.schedule);
});

test("the editor's steps summarise the draft and open only once earlier steps are complete", () => {
  const workspaces = [{ id: "app", name: "App" }] as unknown as Parameters<typeof routineEditorSteps>[3];
  const blank = newRoutineDraft("app", now);
  const fresh = routineEditorSteps(true, blank, null, workspaces, noNames);
  assert.deepEqual(fresh.map((step) => [step.id, step.complete]), [["template", true], ["task", false], ["schedule", true], ["delivery", true]]);
  assert.equal(routineStepReachable(fresh, "task"), true);
  assert.equal(routineStepReachable(fresh, "schedule"), false, "the schedule waits for a name and task");

  const template = ROUTINE_TEMPLATES[0];
  const filled = routineEditorSteps(true, applyRoutineTemplate(blank, template), template.id, workspaces, noNames);
  assert.equal(filled.every((step) => step.complete), true);
  assert.deepEqual(filled.map((step) => step.summary), [template.name, template.name, "Weekdays at 08:30", "App · Chat"]);
  assert.equal(routineStepReachable(filled, "delivery"), true);

  const editing = routineEditorSteps(false, { ...blank, kind: "custom", expression: " " }, null, workspaces, noNames);
  assert.deepEqual(editing.map((step) => step.id), ["task", "schedule", "delivery"]);
  assert.equal(editing[1].complete, false);
});

test("a schedule routine always sends its trigger and heartbeat flags, so an edit can turn them off", () => {
  const input = routineInputFromDraft({ ...newRoutineDraft("app", now), name: "Brief", instruction: "Brief me." }, "ada", now);
  assert.deepEqual(input.trigger, { kind: "schedule" });
  assert.equal(input.quietWhenOk, false);
  assert.equal(input.useHeartbeatFile, false);
  assert.ok(routineInputSchema.safeParse(input).success);
});

test("a connector trigger round-trips through the editor and keeps the hidden schedule", () => {
  const draft = { ...newRoutineDraft("app", now), name: "Triage", instruction: "Triage new issues.", trigger: "connector-poll" as const,
    connectorId: CONNECTOR_ID, tool: " list_issues ", toolArgs: '{"state": "open"}', select: " issues ", idField: "", pollMinutes: 10 };
  const input = routineInputFromDraft(draft, "ada", now);
  assert.deepEqual(input.trigger, { kind: "connector-poll", connectorId: CONNECTOR_ID, tool: "list_issues", args: { state: "open" }, select: "issues", pollMinutes: 10 });
  assert.equal(input.schedule.kind, "weekdays");
  assert.ok(routineInputSchema.safeParse(input).success);
  const again = routineInputFromDraft(routineDraft(saved(input, "r1"), now), "ada", now);
  assert.deepEqual(again, input);
});

test("connector triggers explain what is missing before they can be saved", () => {
  const base = { ...newRoutineDraft("app", now), trigger: "connector-poll" as const };
  assert.deepEqual(routineTriggerFromDraft(base), { ok: false, error: "Choose a connector." });
  assert.deepEqual(routineTriggerFromDraft({ ...base, connectorId: CONNECTOR_ID }), { ok: false, error: "Choose the tool to check." });
  assert.equal(routineTriggerFromDraft({ ...base, connectorId: CONNECTOR_ID, tool: "list", pollMinutes: 1 }).ok, false);
  assert.deepEqual(routineTriggerFromDraft({ ...base, connectorId: CONNECTOR_ID, tool: "list", toolArgs: "[1]" }),
    parseConnectorToolArgs("[1]"));
  assert.throws(() => routineInputFromDraft(base, "ada", now), /Choose a connector/);
  const steps = routineEditorSteps(false, { ...base, name: "n", instruction: "i" }, null, [], noNames);
  assert.equal(steps.find((step) => step.id === "schedule")?.complete, false);
});

test("tool arguments accept blank text or a JSON object only", () => {
  assert.deepEqual(parseConnectorToolArgs("  "), { ok: true, args: {} });
  assert.deepEqual(parseConnectorToolArgs('{"a": 1}'), { ok: true, args: { a: 1 } });
  assert.equal(parseConnectorToolArgs("{oops").ok, false);
  assert.equal(parseConnectorToolArgs("null").ok, false);
  assert.equal(parseConnectorToolArgs('"text"').ok, false);
});

test("a chained routine round-trips, is summarised with its source's name and never offers a loop", () => {
  const morning = saved(routineInputFromDraft({ ...newRoutineDraft("app", now), name: "Morning brief", instruction: "Brief." }, "ada", now), "morning");
  const draft = { ...newRoutineDraft("app", now), name: "Follow up", instruction: "Follow up.", trigger: "after-routine" as const, sourceRoutineId: "morning", onStatus: "any" as const };
  const followUp = saved(routineInputFromDraft(draft, "ada", now), "follow");
  assert.deepEqual(followUp.trigger, { kind: "after-routine", sourceRoutineId: "morning", onStatus: "any" });
  assert.deepEqual(routineInputFromDraft(routineDraft(followUp, now), "ada", now).trigger, followUp.trigger);
  const names = (id: string): string | null => id === "morning" ? "Morning brief" : null;
  const steps = routineEditorSteps(false, draft, null, [], names);
  assert.equal(steps.find((step) => step.id === "schedule")?.summary, 'After "Morning brief" finishes');
  assert.equal(routineTriggerFromDraft({ ...draft, sourceRoutineId: "" }).ok, false);

  const routines = [morning, followUp];
  assert.deepEqual(routineChainSources(routines, null).map((routine) => routine.id), ["morning", "follow"]);
  assert.deepEqual(routineChainSources(routines, "morning").map((routine) => routine.id), [], "the follow-up already runs after it");
  assert.deepEqual(routineChainSources(routines, "follow").map((routine) => routine.id), ["morning"]);
});

test("a template resets an event trigger back to its schedule", () => {
  const draft = applyRoutineTemplate({ ...newRoutineDraft("app", now), trigger: "after-routine" }, ROUTINE_TEMPLATES[0]);
  assert.equal(draft.trigger, "schedule");
});

test("routine rows describe paused, chained and polling routines", () => {
  const base = { active: true, nextRunAt: "2026-11-16T09:00:00.000Z", timezone: "UTC", autoPausedReason: null };
  assert.equal(routineNextRunText({ ...base, active: false, autoPausedReason: "Paused automatically after 3 consecutive failures." }), "Paused automatically");
  assert.equal(routineNextRunText({ ...base, active: false }), "Paused");
  assert.equal(routineNextRunText({ ...base, nextRunAt: null, trigger: { kind: "after-routine", sourceRoutineId: "x", onStatus: "succeeded" } }),
    "Waiting for its source routine");
  assert.match(routineNextRunText({ ...base, trigger: { kind: "connector-poll", connectorId: CONNECTOR_ID, tool: "t", args: {}, pollMinutes: 5 } }), /^Next check /);
  assert.match(routineNextRunText(base), /^Next Mon/);
});

test("routine activity reads as short phrases and mentions auto-pauses only when there are some", () => {
  const stats = { runsLast24h: 1, runsLast7d: 9, succeededLast7d: 6, failedLast7d: 2, skippedLast7d: 1, autoPausedCount: 0 };
  assert.deepEqual(routineActivityPhrases(stats), ["1 run in the last 24 hours", "9 runs in 7 days (6 done, 2 failed, 1 skipped)"]);
  assert.equal(routineActivityPhrases({ ...stats, autoPausedCount: 2 })[2], "2 routines paused automatically");
});
