import { parseOrgActionResult } from "@shared/org-server/actions";
import { organizationChangedChannel, organizationChannel, organizationEventChannel, organizationEventSchema, organizationReplySchema, organizationViewSchema } from "@shared/org-server/gateway";
import { sharedThreadLinkSchema } from "@shared/org-server/threads";
import { z } from "zod";
import type { OrganizationBridge } from "@shared/ipc/types/organizationGateway.types";
import type { OrganizationEvent, OrganizationReply, OrganizationRequest, OrganizationView } from "@shared/types/org-server/gateway.types";
import { invokeIpc } from "./invokeIpc";
import { subscribeToIpcEvent } from "./subscribeToIpcEvent";

const INCOMPATIBLE = "Nora returned an incompatible response for organisations";

async function send(input: OrganizationRequest): Promise<OrganizationReply> {
  const reply = organizationReplySchema.safeParse(await invokeIpc(organizationChannel, input));
  if (!reply.success) throw new Error(INCOMPATIBLE);
  return reply.data;
}

export function createOrganizationBridge(): OrganizationBridge {
  return {
    async request(input) {
      const reply = await send(input);
      if (!reply.ok) throw new Error(reply.message);
      if (!("view" in reply)) throw new Error(INCOMPATIBLE);
      return reply.view;
    },
    async run(server, action) {
      const reply = await send({ kind: "run", server, action });
      if (!reply.ok) return { ok: false, code: reply.code, message: reply.message };
      if (!("result" in reply)) throw new Error(INCOMPATIBLE);
      const value = parseOrgActionResult(action.kind, reply.result);
      if (value === null) throw new Error(INCOMPATIBLE);
      return { ok: true, value };
    },
    onChanged: (listener) => subscribeToIpcEvent<OrganizationView>(organizationChangedChannel, (input) => {
      const view = organizationViewSchema.safeParse(input);
      if (view.success) listener(view.data);
    }),
    onEvent: (listener) => subscribeToIpcEvent<OrganizationEvent>(organizationEventChannel, (input) => {
      const event = organizationEventSchema.safeParse(input);
      if (event.success) listener(event.data);
    }),
    async listThreadLinks() {
      const reply = await send({ kind: "list-thread-links" });
      if (!reply.ok) throw new Error(reply.message);
      if (!("result" in reply)) throw new Error(INCOMPATIBLE);
      const parsed = z.array(sharedThreadLinkSchema).safeParse(reply.result);
      if (!parsed.success) throw new Error(INCOMPATIBLE);
      return parsed.data;
    },
    async saveThreadLink(link) {
      const reply = await send({ kind: "save-thread-link", link });
      if (!reply.ok) throw new Error(reply.message);
      if (!("result" in reply)) throw new Error(INCOMPATIBLE);
      const parsed = sharedThreadLinkSchema.safeParse(reply.result);
      if (!parsed.success) throw new Error(INCOMPATIBLE);
      return parsed.data;
    },
    async deleteThreadLink(conversationId) {
      const reply = await send({ kind: "delete-thread-link", conversationId });
      if (!reply.ok) throw new Error(reply.message);
    }
  };
}
