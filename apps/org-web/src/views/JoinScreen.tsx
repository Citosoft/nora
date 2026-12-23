import { useCallback, useState } from "react";
import { orgServerFailure } from "@shared/org-server/clientErrors";
import { INVITE_PROBLEM_MESSAGES, INVITE_ROLE_PHRASES } from "@shared/org-server/invitePresentation";
import noraMark from "@/assets/noraMark.svg";
import { LoadFailure } from "@/components/LoadFailure";
import { useLoad } from "@/hooks/useLoad";
import { useOrgAction } from "@/hooks/useOrgAction";
import { clearPendingInvite, readPendingInvite } from "@/logic/pendingInvite";
import type { InviteOfferProps, JoinScreenProps } from "@/types/invite.types";

const failureMessage = (error: unknown): string => orgServerFailure(error, "This invite could not be checked.").message;

function InviteProblem({ message, onDismiss }: { readonly message: string; readonly onDismiss: () => void }) {
  return <><h1>This invite can’t be used</h1><p>{message}</p><div className="gate-actions"><button type="button" className="button" onClick={onDismiss}>Go to your organisations</button></div></>;
}

function InviteOffer({ client, invite, onJoined, onDismiss }: InviteOfferProps) {
  const load = useCallback((signal: AbortSignal) => client.run({ kind: "preview-invite", ...invite }, signal), [client, invite]);
  const { state, reload } = useLoad(load, failureMessage);
  const { busy, error, perform } = useOrgAction();

  if (state.status === "loading") return <p role="status">Checking your invite…</p>;
  if (state.status === "failed") return <LoadFailure message={state.message} onRetry={reload} />;
  const { preview } = state.value;
  if (preview.status !== "valid") return <InviteProblem message={INVITE_PROBLEM_MESSAGES[preview.status]} onDismiss={onDismiss} />;

  const accept = (): void => void perform(async (signal) => {
    const { org } = await client.run({ kind: "accept-invite", ...invite }, signal);
    clearPendingInvite();
    onJoined(org.id);
  });
  return (
    <>
      <h1>Join {preview.orgName}</h1>
      <p>You’ve been invited to join as {INVITE_ROLE_PHRASES[preview.role]}. Other members will see your name and email address.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="gate-actions">
        <button type="button" className="button primary" disabled={busy} onClick={accept}>{busy ? "Joining…" : `Join ${preview.orgName}`}</button>
        <button type="button" className="button" disabled={busy} onClick={onDismiss}>Not now</button>
      </div>
    </>
  );
}

/** Where an invite link lands in the browser once signed in. */
export function JoinScreen({ client, accountMenu, onJoined, onDismiss }: JoinScreenProps) {
  const [invite] = useState(readPendingInvite);
  const dismiss = (): void => { clearPendingInvite(); onDismiss(); };
  return (
    <div className="gate">
      <div className="gate-account">{accountMenu}</div>
      <main className="gate-panel">
        <img src={noraMark} alt="Nora" width={40} height={40} />
        {invite === null
          ? <InviteProblem message="Open the invite link again to continue. If it still doesn’t work, ask the person who sent it for a new one." onDismiss={dismiss} />
          : <InviteOffer client={client} invite={invite} onJoined={onJoined} onDismiss={dismiss} />}
      </main>
    </div>
  );
}
