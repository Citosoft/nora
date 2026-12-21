import { methods } from "@agentclientprotocol/sdk";
import type { AcpRuntimeTextInput, GeneratedText } from "@main/types/ai/textGeneration.types";
import { openAcpConnection, withAcpCancellableTimeout } from "./connection";
import { acpStreamText, acpTurnOutcome } from "./normalize";
import { ACP_AGENT_DEFAULT, acpControlChanges } from "./sessionControls";

const SESSION_TIMEOUT_MS = 30_000;
const PROMPT_TIMEOUT_MS = 90_000;

function rejectToolUse(): Promise<never> {
  return Promise.reject(new Error("Tools are unavailable for text generation."));
}

/** Isolated, tool-free ACP session for background text tasks. Authentication stays with the installed agent. */
export async function generateAcpText(input: AcpRuntimeTextInput): Promise<GeneratedText> {
  input.request.signal?.throwIfAborted();
  let activeSessionId: string | null = null;
  let text = "";
  const live = await openAcpConnection(
    {
      kind: input.kind,
      label: input.label,
      executable: input.executable,
      args: input.args,
      environment: input.environment,
      setupTimeoutMs: SESSION_TIMEOUT_MS
    },
    {
      onUpdate: (notification) => {
        if (notification.sessionId !== activeSessionId) return;
        if (notification.update.sessionUpdate === "agent_message_chunk") {
          text += acpStreamText(notification.update.content);
        }
      },
      onPermission: async () => ({ outcome: { outcome: "cancelled" } }),
      onElicitation: async () => ({ action: "decline" }),
      onElicitationComplete: () => {},
      onCursorQuestion: async () => ({ outcome: { outcome: "cancelled" } }),
      onReadTextFile: rejectToolUse,
      onWriteTextFile: rejectToolUse,
      onTerminalCreate: rejectToolUse,
      onTerminalOutput: rejectToolUse,
      onTerminalWaitForExit: rejectToolUse,
      onTerminalKill: rejectToolUse,
      onTerminalRelease: rejectToolUse,
      onExit: () => {}
    }
  );
  try {
    const session = await withAcpCancellableTimeout(
      (requestOptions) => live.agent.request(methods.agent.session.new, { cwd: input.cwd, mcpServers: [] }, requestOptions),
      SESSION_TIMEOUT_MS,
      `${input.label} did not open a session`,
      input.request.signal
    );
    activeSessionId = session.sessionId;
    if (input.model && input.model !== ACP_AGENT_DEFAULT) {
      const resolution = acpControlChanges(session, { model: input.model, reasoning: null, permissionPolicy: ACP_AGENT_DEFAULT });
      if (resolution.ok) {
        for (const change of resolution.changes) {
          if (change.kind === "config") {
            await withAcpCancellableTimeout(
              (requestOptions) => live.agent.request(methods.agent.session.setConfigOption, {
                sessionId: session.sessionId,
                configId: change.configId,
                value: change.value
              }, requestOptions),
              SESSION_TIMEOUT_MS,
              `${input.label} did not apply model selection`,
              input.request.signal
            );
          }
        }
      }
    }
    const responseRule = input.request.outputSchema
      ? `Respond only with valid JSON matching this JSON Schema:\n${JSON.stringify(input.request.outputSchema)}`
      : "Respond only with the requested text.";
    const promptText = `${input.request.system}\nDo not use tools. ${responseRule}\n\n${input.request.user}`;
    const response = await Promise.race([
      withAcpCancellableTimeout(
        (requestOptions) => live.agent.request(methods.agent.session.prompt, {
          sessionId: session.sessionId,
          prompt: [{ type: "text", text: promptText }]
        }, requestOptions),
        PROMPT_TIMEOUT_MS,
        `${input.label} text generation timed out`,
        input.request.signal
      ),
      live.closed.then(() => { throw new Error(`${input.label} exited during text generation`); })
    ]);
    const outcome = acpTurnOutcome(response.stopReason, input.label);
    if (outcome.status !== "completed") {
      throw new Error(outcome.failure?.message ?? `${input.label} did not complete text generation`);
    }
    const trimmed = text.trim();
    if (!trimmed) throw new Error(`${input.label} returned no text`);
    return { text: trimmed, model: input.model, usage: null };
  } finally {
    live.close();
  }
}
