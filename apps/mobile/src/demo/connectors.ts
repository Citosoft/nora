import { CONNECTOR_GALLERY } from "@shared/connectors/gallery";
import type { RemoteConnectorsResponse } from "@shared/types/remote-access/connectors.types";
import type { RuntimeClient } from "@shared/types/remote-access/client/runtimeClient.types";

const MAIL_ID = "00000000-0000-4000-8000-000000000001";

/** An email waiting to be sent in Mira's chat, and services that connect at once, because the demo has no accounts. */
export function demoConnectors(now: () => string): Pick<RuntimeClient, "connectors"> {
  const state: RemoteConnectorsResponse = { signIns: [],
    connectors: [{ id: MAIL_ID, name: "Demo mail", serverName: "demo-mail", galleryId: null, status: "connected", message: null, canSignIn: false }],
    prompts: [{ id: "demo-mail-draft", conversationIds: ["demo-mira"], connectorId: MAIL_ID, connectorName: "Demo mail", serverName: "demo-mail", createdAt: now(),
      mailDraft: { from: "hello@studio.example", to: "sam@fernhill.example", subject: "Your refund",
        body: "Hi Sam,\n\nThanks for getting in touch. I've refunded the second charge, and it should reach your account within five working days.\n\nSorry for the mix-up. If anything else looks wrong, just reply to this email.\n\nBest,\nMira" } }] };
  return {
    connectors: async (request) => {
      if (request.kind === "answer") state.prompts = state.prompts.filter(({ id }) => id !== request.answer.promptId);
      if (request.kind === "connect") {
        const service = CONNECTOR_GALLERY.find(({ id }) => id === request.galleryId);
        if (service && !state.connectors.some(({ galleryId }) => galleryId === service.id)) {
          state.connectors = [...state.connectors, { id: `00000000-0000-4000-8000-${String(state.connectors.length + 1).padStart(12, "0")}`, name: service.name, serverName: service.id,
            galleryId: service.id, status: "connected", message: null, canSignIn: true }];
        }
      }
      return structuredClone(state);
    }
  };
}
