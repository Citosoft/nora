import type { OrganizationBridge } from "@shared/ipc/types/organizationGateway.types";

export const organizationClient: OrganizationBridge = {
  request: (input) => window.nora.organizations.request(input),
  run: (server, action) => window.nora.organizations.run(server, action),
  onChanged: (listener) => window.nora.organizations.onChanged(listener),
  onEvent: (listener) => window.nora.organizations.onEvent(listener),
  listThreadLinks: () => window.nora.organizations.listThreadLinks(),
  saveThreadLink: (link) => window.nora.organizations.saveThreadLink(link),
  deleteThreadLink: (conversationId) => window.nora.organizations.deleteThreadLink(conversationId)
};
