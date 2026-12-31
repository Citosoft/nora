import { openRoutineStore } from "@main/bots/routines/store";
import { createRoutineScheduler } from "@main/bots/routines/scheduler";
import type { BotDefinition } from "@shared/types/bots/bots.types";
import type { WorkspaceRef } from "@shared/types/conversation/contracts.types";
import type { RoutineInput } from "@shared/types/bots/routines.types";
import type { ConnectorToolAccess } from "@main/types/connectors/connectors.types";
import type { RoutineStore } from "@main/types/bots/routines.types";
import { createBotThread, createNoraThread } from "@main/bots/conversations/runner";
import { chatBotFor, isNoraChat } from "@shared/bots/noraChat";
import { bot } from "../../shared/bots/fixtures";
import { fakeHost } from "./fakeHost";

const ref: WorkspaceRef = { projectId: "app", environmentId: "local", checkoutId: "app", path: "/app", branch: "main", access: "read" };

export const daily = (overrides: Partial<RoutineInput> = {}): RoutineInput => ({ botId: "ada", name: "Morning", instruction: "Summarise the inbox.", active: true,
  timezone: "UTC", schedule: { kind: "daily", time: "09:00" }, workspaceId: "app", runIn: "thread", missedPolicy: "skip", ...overrides });

export interface RoutineHarnessOptions {
  store?: RoutineStore;
  reply?: (instruction: string) => string | null | Error;
  /** Overrides the "ada" bot, e.g. to add guardrails. */
  bot?: BotDefinition;
  connectorTools?: ConnectorToolAccess;
  paused?: () => string | null;
}

/** A routine scheduler on an in-memory store, a fake conversation host and a hand-driven clock and timer list. */
export function setup(start: string, options: RoutineHarnessOptions = {}) {
  let now = Date.parse(start);
  let sequence = 0;
  const ada = options.bot ?? bot("ada");
  const fake = fakeHost([ada], (_botId, instruction) => options.reply ? options.reply(instruction) : "Done.");
  const store = options.store ?? openRoutineStore(":memory:");
  const timers: { callback: () => void; at: number }[] = [];
  const changed: string[] = [];
  const errors: unknown[] = [];
  const runner = { host: fake.host, nextId: () => `id${++sequence}` };
  const scheduler = createRoutineScheduler({ store, host: fake.host, nextId: () => `id${++sequence}`, clock: () => now,
    bot: chatBotFor((workspaceId, botId) => workspaceId === "app" && botId === "ada" ? ada : null),
    // Mirrors main's wiring: a bot's routine thread is a bot thread, Nora's is an ordinary Nora thread.
    startThread: (_workspaceId, botId, workspace, title, threadOptions) => isNoraChat(botId)
      ? createNoraThread(runner, null, workspace, title, { kind: "claude", instanceId: "claude", model: "claude-opus-5-5", reasoning: "high", permissionPolicy: "default" }, threadOptions)
      : createBotThread(runner, null, ada, workspace, title, threadOptions),
    workspaces: () => [{ id: "app", name: "App", workspace: ref }],
    schedule: (callback, delayMs) => { const timer = { callback, at: now + delayMs }; timers.push(timer); return () => { timers.splice(timers.indexOf(timer), 1); }; },
    // Runs that never answer time out quickly so a pending run cannot keep the test process alive.
    runTimeoutMs: 200, onChanged: (botId) => changed.push(botId), onError: (error) => errors.push(error),
    ...(options.paused ? { paused: options.paused } : {}),
    ...(options.connectorTools ? { connectorTools: options.connectorTools } : {}) });
  return { fake, store, scheduler, timers, changed, errors, advance(to: string) { now = Date.parse(to); }, get now() { return now; } };
}
