import { getJsonObject, getString, type JsonObject } from "@main/jsonValue";
import type { ModernRelayDeps, ModernRelayOutcome, RelayableCall } from "@main/types/connectors/modernRelay.types";
import { MODERN_ERROR, elicitResultJson, elicitationInput, errorCode, errorReply, failureReply, isModernError, legacyReply, modernRequest, readReply } from "./protocol";

/** A server may ask again after an answer; past this many rounds the call ends rather than prompting the user indefinitely. */
const MAX_ROUNDS = 4;
/** Statuses a handshake-era server answers a session-less request with (no session, unknown session, no POST without one). */
const LEGACY_REFUSALS = new Set([400, 404, 405]);

const reply = (body: ReturnType<typeof legacyReply>): ModernRelayOutcome => ({ kind: "reply", body });

/**
 * Sends a handshake-era runtime's call in the per-request protocol, because servers such as Google's Workspace connectors only ask
 * for confirmation there and refuse the action outright in a handshake session. When the server answers `input_required`, each
 * elicitation is shown to the user in the waiting thread and the call is retried with their answers and the server's state, so a
 * runtime that cannot show confirmations (or never declared it could) still gets the final result. Nothing is ever accepted for the
 * user: a lapse, a closed thread or a request Nora cannot show ends the call with an explanation instead.
 */
export async function relayModernCall(call: RelayableCall, deps: ModernRelayDeps, signal: AbortSignal): Promise<ModernRelayOutcome> {
  let inputResponses: JsonObject | undefined;
  let requestState: string | undefined;
  let refused = false;
  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    // A retry is a new request and needs its own id; the runtime only ever sees its original one.
    const id = round === 0 ? call.message.id : `nora-relay-${round}-${String(call.message.id)}`;
    const response = await deps.post(modernRequest(call, { id, ...(inputResponses ? { inputResponses } : {}), ...(requestState !== undefined ? { requestState } : {}) }), signal);
    if (!response) return { kind: "needs-auth" };
    if (response.status === 401) return { kind: "upstream", response };
    const answer = await readReply(response, id);
    if (round === 0) {
      if (!response.ok && LEGACY_REFUSALS.has(response.status) && !isModernError(answer)) return { kind: "legacy", remember: true };
      const code = errorCode(answer);
      if (code === MODERN_ERROR.unsupportedVersion) return { kind: "legacy", remember: true };
      // Nora's mirrored headers or capabilities did not suit this call; the runtime's own request still can.
      if (code === MODERN_ERROR.headerMismatch || code === MODERN_ERROR.missingCapability) return { kind: "legacy", remember: false };
    }
    if (!answer) return reply(failureReply(call, `${deps.connectorName} did not answer (HTTP ${response.status}).`));
    if ("error" in answer) return reply(errorReply(call.message.id, answer));
    const result = getJsonObject(answer.result) ?? {};
    if (result.resultType !== "input_required") return reply(legacyReply(call.message.id, result));
    if (refused) return reply(failureReply(call, `You did not confirm, so ${deps.connectorName} did not go ahead.`));

    const responses: JsonObject = {};
    for (const [key, value] of Object.entries(getJsonObject(result.inputRequests) ?? {})) {
      const request = getJsonObject(value);
      const input = getString(request?.method) === "elicitation/create" ? elicitationInput(getJsonObject(request?.params)) : null;
      if (!input) return reply(failureReply(call, `${deps.connectorName} asked for input Nora cannot show, so this was not done.`));
      const outcome = await deps.confirm(input, signal);
      if (outcome.kind === "unavailable") {
        return reply(failureReply(call, `${deps.connectorName} needs you to confirm this, and the confirmation can only be shown in a thread. Ask again from a thread.`));
      }
      if (outcome.kind === "unanswered") {
        signal.throwIfAborted();
        return reply(failureReply(call, `${deps.connectorName}'s confirmation was not answered in time, so this was not done. Ask again when you are ready to confirm.`));
      }
      responses[key] = elicitResultJson(outcome.result);
      if (outcome.result.action !== "accept") refused = true;
    }
    inputResponses = responses;
    requestState = getString(result.requestState) ?? undefined;
  }
  return reply(failureReply(call, `${deps.connectorName} kept asking for confirmation, so Nora stopped. Try again.`));
}
