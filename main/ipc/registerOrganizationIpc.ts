import { organizationChannel, organizationReplySchema, organizationRequestSchema } from "@shared/org-server/gateway";
import type { OrganizationReply } from "@shared/types/org-server/gateway.types";
import type { OrganizationIpcDeps } from "@main/types/org-server/organizationIpc.types";
import { orgServerFailure } from "@shared/org-server/clientErrors";
import type { z } from "zod";

type ParsedRequest = z.output<typeof organizationRequestSchema>;

async function apply(deps: OrganizationIpcDeps, request: ParsedRequest): Promise<OrganizationReply> {
  const { service } = deps;
  switch (request.kind) {
    case "view": return { ok: true, view: service.view() };
    case "refresh": return { ok: true, view: await service.refresh() };
    case "add-server": return { ok: true, view: await service.addServer(request.server) };
    case "remove-server": return { ok: true, view: await service.removeServer(request.server) };
    case "open-invite":
      return service.openInvite(request.link) ? { ok: true, view: service.view() }
        : { ok: false, code: "invalid", message: "That is not a Nora invite link." };
    case "dismiss-invite": return { ok: true, view: service.dismissInvite() };
    case "select-org": return { ok: true, view: await service.selectOrg(request.org) };
    case "accept-invite": return { ok: true, view: await service.acceptInvite() };
    case "run": {
      const outcome = await service.run(request.server, request.action);
      if (outcome.ok && (
        request.action.kind === "create-thread"
        || request.action.kind === "post-thread-messages"
        || request.action.kind === "mark-thread-read"
        || request.action.kind === "delete-thread"
      )) {
        deps.threads?.refresh();
      }
      return outcome.ok ? { ok: true, result: outcome.value } : { ok: false, code: outcome.code, message: outcome.message };
    }
    case "list-thread-links":
      return { ok: true, result: deps.threads ? await deps.threads.listLinks() : [] };
    case "save-thread-link":
      if (!deps.threads) return { ok: false, code: null, message: "Shared threads are unavailable." };
      return { ok: true, result: await deps.threads.saveLink(request.link) };
    case "delete-thread-link":
      if (!deps.threads) return { ok: false, code: null, message: "Shared threads are unavailable." };
      await deps.threads.deleteLink(request.conversationId);
      return { ok: true, result: { deleted: true } };
  }
}

/** Organisation settings and org features read and change organisations here; view changes and live events are pushed separately. */
export function registerOrganizationIpc(deps: OrganizationIpcDeps): () => void {
  deps.ipc.handle(organizationChannel, async (event, input) => {
    if (!deps.isAllowedSender(event)) return { ok: false, code: "forbidden", message: "This window cannot manage organisations" };
    const parsed = organizationRequestSchema.safeParse(input);
    if (!parsed.success) return { ok: false, code: "invalid", message: parsed.error.issues[0]?.message ?? "This organisation request is not valid" };
    try { return organizationReplySchema.parse(await apply(deps, parsed.data)); }
    catch (error) { return { ok: false, ...orgServerFailure(error, "Organisations could not be updated") }; }
  });
  return () => { deps.ipc.removeHandler(organizationChannel); };
}
