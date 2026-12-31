import type { RemoteAuditEntry } from "@shared/types/remote-access/remoteAccess.types";
import type { RemoteIdentity } from "@main/types/remote-access/auth.types";
import type { RuntimeApiOptions } from "@main/types/remote-access/http/runtime.types";
import { describeRuntimeFailure } from "./failure";

/** Runs a remote action and notes who asked and whether it was accepted; failing to note it never fails the action. */
export async function recordRemoteAction<T>(options: RuntimeApiOptions, identity: RemoteIdentity,
  subject: Pick<RemoteAuditEntry, "action" | "conversationId" | "targetId">, run: () => T | Promise<T>): Promise<T> {
  const record = (outcome: RemoteAuditEntry["outcome"], code: string | null): void => {
    try { options.record({ at: new Date(options.now()).toISOString(), ...subject, outcome, code, userId: identity.userId, sessionId: identity.sessionId }); }
    catch { console.error("Remote activity could not be recorded."); }
  };
  let result: T;
  try { result = await run(); }
  catch (error) { record("rejected", describeRuntimeFailure(error).code); throw error; }
  record("accepted", null);
  return result;
}
