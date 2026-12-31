import { ExecutionCommandError } from "@main/execution/errors";
import type { SoftwareIpcDeps } from "@main/types/software-updates/ipc.types";
import { computerSoftwareReplySchema, computerSoftwareRequestSchema, softwareChannel } from "@shared/software-updates/contracts";

/** What each of the account's computers runs, and updating it; a null computer is this one. */
export function registerSoftwareIpc({ ipc, local, remote, isAllowedSender }: SoftwareIpcDeps): void {
  ipc.handle(softwareChannel, async (event, input) => {
    if (!isAllowedSender(event)) return { ok: false, message: "This window cannot manage updates" };
    const parsed = computerSoftwareRequestSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: "This update request is not valid" };
    const { runtimeId, request } = parsed.data;
    try {
      if (runtimeId === null) return computerSoftwareReplySchema.parse({ ok: true, software: await local.handle(request) });
      const endpoint = remote(runtimeId);
      if (!endpoint) return { ok: false, message: "This computer is no longer on your account" };
      return computerSoftwareReplySchema.parse({ ok: true, software: await endpoint.software(request) });
    } catch (error) {
      console.error("[software-updates] request failed", error);
      return { ok: false, message: error instanceof ExecutionCommandError ? error.message : request.kind === "read" ? "Updates could not be checked" : "The update could not be started" };
    }
  });
}
