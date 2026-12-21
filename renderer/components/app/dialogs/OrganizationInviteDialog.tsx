import { useState } from "react";
import { AlertCircle, ArrowRight, Building2, Lock } from "lucide-react";
import { accountClient } from "@/components/app/clients/accountClient";
import { useAccount } from "@/components/app/hooks/useAccount";
import { useOptionalOrganizationPorts } from "@/components/app/hooks/useOrganizationPorts";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { serverDisplayHost } from "@/components/app/logic/organizations/orgSelection";
import { OrgModalFrame } from "@/components/app/panels/settings/organizations/OrgModalFrame";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DialogBody, DialogFooter } from "@/components/ui/dialog";
import { isAccountAdmin } from "@shared/account/roles";
import { NORA_CLOUD_ORG_SERVER_URL } from "@shared/org-server/constants";

/**
 * Always mounted in the signed-in shell so `nora://join/...` deep links and pasted invite links
 * prompt the user from any screen.
 */
export function OrganizationInviteDialog() {
  const orgs = useOptionalOrganizationPorts();
  const account = useAccount();
  const isAdmin = isAccountAdmin(account);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const invite = orgs?.view?.pendingInvite ?? null;
  if (!orgs || !invite) return null;

  const signedIn = orgs.view?.signedIn ?? false;
  const accountName = account.status === "signed-in" ? account.user.name : null;
  const matchingServer = (orgs.view?.servers ?? []).find((server) => server.origin === invite.server);
  const isNoraCloud = matchingServer?.isNoraCloud ?? invite.server === NORA_CLOUD_ORG_SERVER_URL;
  const serverLabel = matchingServer?.name ?? (isNoraCloud ? "Nora Cloud" : serverDisplayHost(invite.server));

  const dismiss = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    const outcome = await orgs.request({ kind: "dismiss-invite" });
    if (!outcome.ok) setError(outcome.message);
    setBusy(false);
  };

  const accept = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    const outcome = await orgs.request({ kind: "accept-invite" });
    setBusy(false);
    if (!outcome.ok) {
      setError(outcome.message);
      return;
    }
    orgs.selectOrg({ server: invite.server, orgId: invite.orgId });
    orgs.openSettings();
  };

  const openSignIn = (): void => {
    setError(null);
    void accountClient.open("manage").catch((cause: unknown) => {
      setError(readIpcErrorMessage(cause, "Could not open account sign-in."));
    });
  };

  return (
    <OrgModalFrame
      open
      busy={busy}
      icon={Building2}
      eyebrow="Team invitation"
      title="Join organisation"
      description="Review your invitation details before joining this workspace."
      onClose={() => void dismiss()}
    >
      <DialogBody className="space-y-4 px-6 py-5">
        <div className="flex items-start gap-3.5 rounded-xl border border-border/70 bg-muted/20 p-4">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
            <Building2 className="size-4.5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1 space-y-1 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-foreground">{serverLabel}</span>
              <Badge variant="secondary" className="text-[11px]">
                {isNoraCloud ? "Nora Cloud" : "Company workspace"}
              </Badge>
            </div>
            <div className="text-xs text-muted-foreground">
              {accountName ? `Joining as ${accountName}` : "Sign in to accept this invitation"}
            </div>
            {!isNoraCloud ? (
              <p className="pt-1 text-xs leading-5 text-muted-foreground">
                Nora will connect to this private company workspace automatically when you join.
              </p>
            ) : null}
            {isAdmin ? (
              <div className="space-y-0.5 pt-1.5 font-mono text-[11px] text-muted-foreground">
                <div className="break-all">Server: {invite.server}</div>
                <div>Organisation ID: {invite.orgId}</div>
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-lg border border-border/60 bg-muted/20 px-3.5 py-2.5 text-xs leading-5 text-muted-foreground">
          <Lock className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>
            Your name and email will be visible to organisation members. Personal chats and account credentials remain private.
          </span>
        </div>

        {!signedIn ? (
          <p className="text-xs leading-5 text-muted-foreground">Sign in to your Nora account to accept this invitation.</p>
        ) : null}
        {error ? (
          <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-xs leading-5 text-destructive">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        ) : null}
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="ghost" disabled={busy} onClick={() => void dismiss()}>
          Dismiss
        </Button>
        {signedIn ? (
          <Button type="button" className="gap-1.5" disabled={busy} onClick={() => void accept()}>
            <span>{busy ? "Joining…" : "Join organisation"}</span>
            {!busy ? <ArrowRight className="size-3.5" aria-hidden="true" /> : null}
          </Button>
        ) : (
          <Button type="button" disabled={busy} onClick={openSignIn}>
            Sign in
          </Button>
        )}
      </DialogFooter>
    </OrgModalFrame>
  );
}
