import { REMOTE_API_VERSION } from "@shared/remote-access/constants";
import { RemoteRequestError } from "@shared/remote-access/client/remoteRequestError";
import { capabilityGate } from "@shared/remote-access/client/runtimeCompatibility";
import type { RuntimeInfo } from "@shared/types/remote-access/runtimeApi.types";
import { ExecutionCommandError } from "@main/execution/errors";

/** Why this version of Nora cannot work with that computer's, or null when it can. */
export function describeMismatch(name: string, info: RuntimeInfo): string | null {
  if (info.apiVersion > REMOTE_API_VERSION) return `${name} runs a newer version of Nora. Update Nora on this computer to use it.`;
  return capabilityGate(info, "threads.control").enabled ? null : `${name} runs an older version of Nora. Update Nora on it to use it from here.`;
}

/** The shared client words failures for a phone with one computer; a desktop has several, so name the one that failed. */
export function describeRemoteFailure(name: string, error: unknown): string {
  if (!(error instanceof RemoteRequestError)) return `Nora could not reach ${name}. Try again.`;
  const { failure } = error;
  switch (failure.kind) {
    case "network":
    case "timeout":
    case "http": return `${name} isn't answering. Check it's on, awake and running Nora.`;
    case "invalid-response": return `${name} runs a different version of Nora. Update Nora on both computers, then try again.`;
    case "signed-out": return error.message;
    // The computer's own explanation is already written for people; only an expired sign-in needs the shared wording.
    case "api": return failure.code === "unauthenticated" ? error.message : failure.message;
  }
}

function commandCode(error: unknown): ExecutionCommandError["code"] {
  switch (error instanceof RemoteRequestError ? error.code : null) {
    case "not-found": return "missing";
    case "conflict": return "conflict";
    case "expired": return "expired";
    case "invalid": case "too-large": return "invalid";
    case "cursor-unavailable": return "cursor";
    default: return "unavailable";
  }
}

export function toExecutionError(name: string, error: unknown): ExecutionCommandError {
  return error instanceof ExecutionCommandError ? error : new ExecutionCommandError(commandCode(error), describeRemoteFailure(name, error));
}
