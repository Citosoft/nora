import { NORA_RELAY_NAME, REMOTE_API_VERSION } from "@shared/remote-access/constants";
import { runtimeInfoSchema, runtimeApiErrorSchema, RUNTIME_ROUTES } from "@shared/remote-access/runtimeApi";
import type { RuntimeApiErrorCode } from "@shared/types/remote-access/runtimeApi.types";
import type { OfflineReason, ProbeOptions, RuntimeReachability } from "@shared/types/remote-access/client/reachability.types";
import { requestJson } from "@shared/remote-access/client/requestJson";
import { RemoteRequestError } from "@shared/remote-access/client/remoteRequestError";
import { runtimeOrigin } from "@shared/remote-access/client/runtimeOrigin";

/**
 * Asks the runtime itself whether it is reachable, with authenticated `GET /v1/runtime/info`. The tunnel answers with an error page when the computer is off, so only a valid reply counts as online.
 */
export async function probeRuntime(options: ProbeOptions): Promise<RuntimeReachability> {
  const checkedAt = () => options.now().toISOString();
  try {
    const info = await requestJson<{ apiVersion: number }, RuntimeApiErrorCode>({
      service: "runtime", method: "GET", url: `${runtimeOrigin(options.hostname)}${RUNTIME_ROUTES.info}`, getToken: options.getToken,
      fetch: options.fetch, timeoutMs: options.timeoutMs, schema: runtimeInfoSchema, errorSchema: runtimeApiErrorSchema
    });
    return { status: "online", apiVersion: info.apiVersion, compatible: info.apiVersion === REMOTE_API_VERSION, checkedAt: checkedAt() };
  } catch (error) {
    return { status: "offline", reason: offlineReason(error), checkedAt: checkedAt() };
  }
}

/** Why a runtime that failed to answer counts as offline. */
export function offlineReason(error: unknown): OfflineReason {
  if (!(error instanceof RemoteRequestError)) return "unexpected-reply";
  switch (error.failure.kind) {
    case "timeout": return "timeout";
    case "network": return "unreachable";
    case "api":
      if (error.failure.code === "forbidden") return "refused";
      return ["unavailable", "unauthenticated"].includes(error.failure.code) ? "unavailable" : "unexpected-reply";
    case "http": return error.failure.status >= 500 ? "unreachable" : "unexpected-reply";
    case "signed-out": return "unavailable";
    case "invalid-response": return "unexpected-reply";
  }
}

export function describeReachability(reachability: RuntimeReachability): string {
  switch (reachability.status) {
    case "checking": return "Checking…";
    case "online": return reachability.compatible ? "Online" : "Online, but needs an update";
    case "offline":
      switch (reachability.reason) {
        case "timeout": return "Offline · Not answering";
        case "unreachable": return "Offline";
        case "unavailable": return `${NORA_RELAY_NAME} is paused`;
        case "refused": return "No access";
        case "unexpected-reply": return "Offline · Unexpected reply";
      }
  }
}
