import { useEffect, useState } from "react";
import { pushPayloadDataSchema } from "@shared/remote-access/push";
import type { PendingPushDecision } from "@/types/pushNotifications.types";
import { router } from "expo-router";
import { useAppAccount } from "@/hooks/useAppAccount";
import { skipDefaultRuntimeOpen } from "@/hooks/useOpenDefaultRuntimeOnce";
import { pushNotifications } from "@/platform/pushNotifications";
import { pushTapHref } from "@/push/pushTaps";

/**
 * Opens what a tapped notification points at. A tap that arrives before sign-in finishes (including the one that
 * launched the app) waits until the account is signed in; demo mode never follows real notifications.
 */
export function usePushNotificationTaps() {
  const account = useAppAccount();
  const [decision, setDecision] = useState<PendingPushDecision | null>(null);
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  useEffect(() => pushNotifications.onTap((data, action) => {
    const parsed = pushPayloadDataSchema.safeParse(data);
    if (action && parsed.success && parsed.data.target.kind === "inbox" && account.status !== "demo") {
      setDecision({ runtimeId: parsed.data.installationId, id: parsed.data.id, action });
    }
    const href = pushTapHref(data);
    if (href) setPendingHref(href);
  }), [account.status]);

  useEffect(() => {
    if (pendingHref === null || account.status !== "signed-in") return;
    setPendingHref(null);
    // The tapped thread wins over "Open at launch".
    skipDefaultRuntimeOpen();
    router.push(pendingHref);
  }, [pendingHref, account.status]);
  return { decision: account.status === "signed-in" ? decision : null, setDecision };
}
