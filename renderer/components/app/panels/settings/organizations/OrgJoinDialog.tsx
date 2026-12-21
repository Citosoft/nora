import { useState, type FormEvent } from "react";
import { AlertCircle, ArrowRight, CheckCircle2, Link2, Lock } from "lucide-react";
import { useAccount } from "@/components/app/hooks/useAccount";
import { useOrganizationPorts } from "@/components/app/hooks/useOrganizationPorts";
import { serverDisplayHost } from "@/components/app/logic/organizations/orgSelection";
import { OrgModalFrame } from "./OrgModalFrame";
import type { OrgJoinDialogProps } from "@/components/app/types/organizations.types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DialogBody, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { isAccountAdmin } from "@shared/account/roles";
import { NORA_CLOUD_ORG_SERVER_URL } from "@shared/org-server/constants";
import { parseInviteLink } from "@shared/org-server/inviteLinks";

export function OrgJoinDialog({ open, onClose, onAccepted }: OrgJoinDialogProps) {
  const account = useAccount();
  const isAdmin = isAccountAdmin(account);
  const { view, request, selectOrg } = useOrganizationPorts();
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsed = link.trim() ? parseInviteLink(link) : null;
  const matchingServer = parsed
    ? (view?.servers ?? []).find((server) => server.origin === parsed.server)
    : undefined;
  const isNoraCloud = parsed ? (matchingServer?.isNoraCloud ?? parsed.server === NORA_CLOUD_ORG_SERVER_URL) : true;
  const workspaceLabel = parsed
    ? (matchingServer?.name ?? (isNoraCloud ? "Nora Cloud" : serverDisplayHost(parsed.server)))
    : null;
  const accountName = account.status === "signed-in" ? account.user.name : null;

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!parsed) {
      setError("That doesn't look like a valid Nora invitation link. Check the full link from your teammate or admin.");
      return;
    }
    setBusy(true);
    setError(null);
    const opened = await request({ kind: "open-invite", link: link.trim() });
    if (!opened.ok) {
      setError(opened.message);
      setBusy(false);
      return;
    }
    const accepted = await request({ kind: "accept-invite" });
    setBusy(false);
    if (!accepted.ok) {
      // Clear pending invite so the global invite dialog does not pop up with the failed link behind this modal.
      void request({ kind: "dismiss-invite" });
      setError(accepted.message);
      return;
    }
    selectOrg({ server: parsed.server, orgId: parsed.orgId });
    setLink("");
    onAccepted();
    onClose();
  };

  return (
    <OrgModalFrame
      open={open}
      busy={busy}
      icon={Link2}
      eyebrow="Team invitation"
      title="Join an organisation"
      description="Accept an invitation link shared by your team administrator."
      onClose={onClose}
    >
      <form onSubmit={(event) => void submit(event)} className="flex min-h-0 flex-1 flex-col">
        <DialogBody className="space-y-4 px-6 py-5">
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium text-foreground">Invitation link</span>
            <Input
              autoFocus
              value={link}
              disabled={busy}
              placeholder="Paste your invitation link here"
              onChange={(event) => { setLink(event.target.value); setError(null); }}
            />
          </label>

          {parsed ? (
            <div className="space-y-2 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.04] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-xs font-medium text-foreground">
                  <CheckCircle2 className="size-4 shrink-0 text-emerald-500" aria-hidden="true" />
                  Valid invitation link detected
                </span>
                <Badge variant="secondary" className="text-[11px]">
                  {isNoraCloud ? workspaceLabel : "Company workspace"}
                </Badge>
              </div>
              <div className="space-y-0.5 pl-6 text-xs text-muted-foreground">
                <div>Workspace: <span className="font-medium text-foreground">{workspaceLabel}</span></div>
                {accountName ? (
                  <div>Joining as <span className="font-medium text-foreground">{accountName}</span></div>
                ) : null}
                {!isNoraCloud ? (
                  <div className="pt-0.5">Nora will connect to this private company workspace automatically.</div>
                ) : null}
                {isAdmin ? (
                  <div className="space-y-0.5 pt-1 font-mono text-[11px]">
                    <div className="break-all">Server: {parsed.server}</div>
                    <div>Org ID: {parsed.orgId}</div>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="flex items-start gap-2.5 rounded-lg border border-border/60 bg-muted/20 px-3.5 py-2.5 text-xs leading-5 text-muted-foreground">
            <Lock className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span>
              Your name and email will be visible to organisation members. Personal chats and account credentials remain private.
            </span>
          </div>

          {error ? (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-xs leading-5 text-destructive">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="submit" className="gap-1.5" disabled={busy || !link.trim()}>
            <span>{busy ? "Joining…" : "Join organisation"}</span>
            {!busy ? <ArrowRight className="size-3.5" aria-hidden="true" /> : null}
          </Button>
        </DialogFooter>
      </form>
    </OrgModalFrame>
  );
}
