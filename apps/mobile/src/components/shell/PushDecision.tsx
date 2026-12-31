import { useEffect, useRef } from "react";
import { Alert } from "react-native";
import { useRuntimeSession } from "@/hooks/useRuntimeSession";
import type { PendingPushDecision } from "@/types/pushNotifications.types";
import type { RuntimeClient } from "@shared/types/remote-access/client/runtimeClient.types";

/** Resolve the notification against the signed-in computer's current inbox, never trust a pushed server or approver. */
async function respond(client: RuntimeClient, request: PendingPushDecision) {
  const item = (await client.inbox()).items.find(entry => entry.id === request.id);
  if (item?.kind === "workflow" && item.decision) {
    await client.updateInbox({ kind: "workflow-decision", requestId: item.decision.id, approved: request.action === "approved" });
  } else if (item?.kind === "org-approval") {
    await client.respondOrgApproval({ server: item.server, orgId: item.orgId, approvalId: item.approvalId,
      input: { decision: request.action, comment: "" } });
  } else throw new Error("This request is no longer pending.");
}

export function PushDecision({ request, clear }: { request: PendingPushDecision; clear: (value: null) => void }) {
  const lookup = useRuntimeSession(request.runtimeId);
  const sent = useRef<PendingPushDecision | null>(null);
  useEffect(() => {
    if (lookup.status === "loading" || sent.current === request) return;
    sent.current = request;
    clear(null);
    if (lookup.status !== "ready") { Alert.alert("Computer unavailable", lookup.message); return; }
    void respond(lookup.session.client, request).catch((error: unknown) => {
      Alert.alert("Check your Inbox", error instanceof Error ? error.message : "Could not send your decision.");
    });
  }, [lookup, request, clear]);
  return null;
}
