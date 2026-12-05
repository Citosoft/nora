import { methods } from "@agentclientprotocol/sdk";
import type { SessionInfo, SessionUpdate } from "@agentclientprotocol/sdk";
import type { AcpExternalSessionsDeps } from "@main/types/execution/acp.types";
import type { ExternalSessionReader, ExternalTranscript, ExternalTurn } from "@main/types/execution/externalSessions.types";
import type { ExternalSession } from "@shared/types/conversation/externalSessions.types";
import type { TimelineItem, ToolActivity } from "@shared/types/conversation/contracts.types";
import { ExecutionCommandError } from "@main/execution/errors";
import { isExternalWorkspace } from "@main/providers/externalWorkspace";
import { acpPlanSteps, acpStreamText, applyAcpToolUpdate } from "./normalize";

const MAX_LIST_PAGES = 20;

function validIsoDatetime(value: string | null | undefined, fallback: string): string {
  if (!value) return fallback;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? fallback : new Date(parsed).toISOString();
}

function mapSessionInfo(entry: SessionInfo, deps: Pick<AcpExternalSessionsDeps, "kind" | "instanceId" | "label" | "now">): ExternalSession {
  const timestamp = validIsoDatetime(entry.updatedAt, deps.now());
  return {
    origin: "cli",
    id: entry.sessionId,
    title: entry.title?.trim() || `${deps.label} conversation`,
    providerKind: deps.kind,
    instanceId: deps.instanceId,
    cwd: entry.cwd,
    createdAt: timestamp,
    updatedAt: timestamp
  };
}

/** Projects replayed ACP `session/load` notifications into Nora's `ExternalTranscript` format. */
export function normalizeAcpHistory(session: ExternalSession, updates: readonly SessionUpdate[]): ExternalTranscript {
  const turns: ExternalTurn[] = [];
  let userBuffer = "";
  let assistantBuffer = "";
  let thoughtBuffer = "";
  let itemCounter = 0;
  const tools = new Map<string, ToolActivity>();

  const flushText = (kind: "message" | "reasoning"): void => {
    const activeTurn = turns.at(-1);
    if (!activeTurn) return;
    const text = kind === "message" ? assistantBuffer : thoughtBuffer;
    if (!text) return;
    if (kind === "message") assistantBuffer = "";
    else thoughtBuffer = "";
    const id = `${activeTurn.id}:${kind}:${itemCounter++}`;
    const item: TimelineItem = kind === "message"
      ? { id, runId: activeTurn.id, createdAt: session.createdAt, kind: "message", role: "assistant", text, complete: true }
      : { id, runId: activeTurn.id, createdAt: session.createdAt, kind: "reasoning", text, complete: true };
    activeTurn.items.push(item);
    if (kind === "message") activeTurn.state = "completed";
  };

  const flushUser = (): void => {
    const trimmed = userBuffer.trim();
    userBuffer = "";
    if (!trimmed) return;
    flushText("reasoning");
    flushText("message");
    tools.clear();
    const id = `turn-${turns.length + 1}`;
    const turn: ExternalTurn = {
      id,
      instruction: trimmed,
      state: "completed",
      items: [{ id: `${id}:user`, runId: id, createdAt: session.createdAt, kind: "message", role: "user", text: trimmed, complete: true }]
    };
    turns.push(turn);
  };

  for (const update of updates) {
    if (update.sessionUpdate === "user_message_chunk") {
      userBuffer += acpStreamText(update.content);
      continue;
    }
    if (userBuffer) flushUser();
    const activeTurn = turns.at(-1);
    if (!activeTurn) continue;

    switch (update.sessionUpdate) {
      case "agent_message_chunk":
        flushText("reasoning");
        assistantBuffer += acpStreamText(update.content);
        break;
      case "agent_thought_chunk":
        flushText("message");
        thoughtBuffer += acpStreamText(update.content);
        break;
      case "tool_call":
      case "tool_call_update": {
        flushText("reasoning");
        flushText("message");
        const previous = tools.get(update.toolCallId);
        const mapped = applyAcpToolUpdate(previous, update, {
          id: `${activeTurn.id}:tool:${update.toolCallId}`,
          runId: activeTurn.id,
          createdAt: session.createdAt
        });
        if (mapped) {
          tools.set(update.toolCallId, mapped);
          const existingIndex = activeTurn.items.findIndex((entry) => entry.id === mapped.id);
          if (existingIndex >= 0) activeTurn.items[existingIndex] = mapped;
          else activeTurn.items.push(mapped);
        }
        break;
      }
      case "plan": {
        flushText("reasoning");
        flushText("message");
        const id = `${activeTurn.id}:plan`;
        const plan: TimelineItem = { id, runId: activeTurn.id, createdAt: session.createdAt, kind: "plan", steps: acpPlanSteps(update.entries) };
        const existingIndex = activeTurn.items.findIndex((entry) => entry.id === id);
        if (existingIndex >= 0) activeTurn.items[existingIndex] = plan;
        else activeTurn.items.push(plan);
        break;
      }
      default:
        break;
    }
  }

  if (userBuffer) flushUser();
  flushText("reasoning");
  flushText("message");
  return { session, turns };
}

/** Exposes ACP `session/list` (and optional `session/load` replay) as a Nora `ExternalSessionReader`. */
export function createAcpExternalSessions(deps: AcpExternalSessionsDeps): ExternalSessionReader {
  const listAll = async (workspacePath: string): Promise<ExternalSession[]> => {
    const live = await deps.connect();
    if (!live.init.agentCapabilities?.sessionCapabilities?.list) return [];
    const results: ExternalSession[] = [];
    const seen = new Set<string>();
    let cursor: string | null | undefined;
    for (let page = 0; page < MAX_LIST_PAGES; page++) {
      const response = await deps.requestWithTimeout(
        (options) => live.agent.request(methods.agent.session.list, { cwd: workspacePath, ...(cursor ? { cursor } : {}) }, options),
        `${deps.label} did not list sessions`
      );
      for (const entry of response.sessions) {
        if (seen.has(entry.sessionId)) continue;
        seen.add(entry.sessionId);
        if (entry.cwd && await isExternalWorkspace(entry.cwd, workspacePath)) {
          results.push(mapSessionInfo(entry, deps));
        }
      }
      if (!response.nextCursor || response.nextCursor === cursor) break;
      cursor = response.nextCursor;
    }
    return results;
  };

  return {
    async list(workspace) {
      return listAll(workspace.path);
    },
    async read(workspace, sessionId) {
      const sessions = await listAll(workspace.path);
      const session = sessions.find((entry) => entry.id === sessionId);
      if (!session) {
        throw new ExecutionCommandError("missing", `This ${deps.label} conversation is unavailable in this workspace`);
      }
      const live = await deps.connect();
      if (!live.init.agentCapabilities?.loadSession) {
        return { session, turns: [] };
      }
      const updates = await deps.captureLoadUpdates(sessionId, async () => {
        await deps.requestWithTimeout(
          (options) => live.agent.request(methods.agent.session.load, { sessionId, cwd: workspace.path, mcpServers: [] }, options),
          `${deps.label} did not load the session`
        );
      });
      return normalizeAcpHistory(session, updates);
    }
  };
}
