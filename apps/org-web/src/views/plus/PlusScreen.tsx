import { useCallback } from "react";
import { orgServerFailure } from "@shared/org-server/clientErrors";
import { LoadFailure } from "@/components/LoadFailure";
import { Skeleton } from "@/components/Skeleton";
import { useToaster } from "@/context/toasts";
import { useCheckoutReturn } from "@/hooks/useCheckoutReturn";
import { useLoad } from "@/hooks/useLoad";
import { useOrgAction } from "@/hooks/useOrgAction";
import { useRefreshOnReturn } from "@/hooks/useRefreshOnReturn";
import { plusSummary } from "@/logic/billing";
import type { BillingActionId } from "@/types/billing.types";
import type { PlusScreenProps } from "@/types/plus.types";
import { PlusPage } from "./PlusPage";
import { PlusPlan } from "./PlusPlan";

const failureMessage = (error: unknown): string => orgServerFailure(error, "Nora Plus could not be loaded.").message;

/** Where the app sends someone to subscribe for themselves. Stands alone, because they may be in no organisation. */
export function PlusScreen({ client, accountMenu }: PlusScreenProps) {
  const { notify } = useToaster();
  const load = useCallback((signal: AbortSignal) => client.run({ kind: "get-plus" }, signal), [client]);
  const { state, reload } = useLoad(load, failureMessage);
  const { busy, error, perform } = useOrgAction();
  useRefreshOnReturn(reload);
  const subscribed = state.status === "ready" && state.value.state === "active";
  const confirming = useCheckoutReturn(subscribed, useCallback(() => notify("You have Nora Plus"), [notify]));
  const open = (id: BillingActionId): void => void perform(async (signal) => {
    const { url } = await client.run({ kind: id === "subscribe" ? "open-plus-checkout" : "open-plus-portal" }, signal);
    window.location.assign(url);
  });
  return (
    <PlusPage accountMenu={accountMenu}>
      {state.status === "loading" && <Skeleton label="Checking your subscription" rows={5} />}
      {state.status === "failed" && <LoadFailure message={state.message} onRetry={reload} />}
      {state.status === "ready" && <PlusPlan plan={state.value} summary={plusSummary(state.value)} confirming={confirming}
        busy={busy} error={error} onOpen={open} onCheck={reload} />}
    </PlusPage>
  );
}
