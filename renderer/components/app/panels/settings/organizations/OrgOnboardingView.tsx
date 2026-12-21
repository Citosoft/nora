import { useState, type FormEvent } from "react";
import { AlertCircle, ArrowRight, Building2, CheckCircle2, ChevronDown, ChevronRight, Link2, Lock, Package, ShieldCheck } from "lucide-react";
import { useAccount } from "@/components/app/hooks/useAccount";
import { useOrganizationPorts } from "@/components/app/hooks/useOrganizationPorts";
import { serverDisplayHost } from "@/components/app/logic/organizations/orgSelection";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { OrgOnboardingViewProps } from "@/components/app/types/organizations.types";
import { NORA_CLOUD_ORG_SERVER_URL } from "@shared/org-server/constants";
import { parseInviteLink } from "@shared/org-server/inviteLinks";

const ENTERPRISE_PILLARS = [
  {
    icon: Package,
    title: "Shared library",
    description: "Distribute approved bots, workflows and apps across teams."
  },
  {
    icon: ShieldCheck,
    title: "Role-based access",
    description: "Control who publishes, approves and manages membership."
  },
  {
    icon: Lock,
    title: "Private by default",
    description: "Conversations and personal credentials stay on each device."
  }
] as const;

export function OrgOnboardingView({ isAdmin, pending, onCreateOpen, onAddServer, onJoined }: OrgOnboardingViewProps) {
  const account = useAccount();
  const { view, request, selectOrg } = useOrganizationPorts();
  const [inviteLink, setInviteLink] = useState("");
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const [companySetupOpen, setCompanySetupOpen] = useState(false);
  const [companyAddress, setCompanyAddress] = useState("");
  const [connectingCompany, setConnectingCompany] = useState(false);
  const [companyError, setCompanyError] = useState<string | null>(null);

  const parsedInvite = inviteLink.trim() ? parseInviteLink(inviteLink) : null;
  const matchingServer = parsedInvite
    ? (view?.servers ?? []).find((server) => server.origin === parsedInvite.server)
    : undefined;
  const inviteWorkspaceLabel = parsedInvite
    ? (matchingServer?.name ?? (parsedInvite.server === NORA_CLOUD_ORG_SERVER_URL ? "Nora Cloud" : serverDisplayHost(parsedInvite.server)))
    : null;
  const accountName = account.status === "signed-in" ? account.user.name : null;

  const submitInvite = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!parsedInvite) {
      setJoinError("That doesn't look like a valid Nora invitation link. Check the full link from your teammate or admin.");
      return;
    }
    setJoining(true);
    setJoinError(null);
    const opened = await request({ kind: "open-invite", link: inviteLink.trim() });
    if (!opened.ok) {
      setJoinError(opened.message);
      setJoining(false);
      return;
    }
    const accepted = await request({ kind: "accept-invite" });
    setJoining(false);
    if (!accepted.ok) {
      void request({ kind: "dismiss-invite" });
      setJoinError(accepted.message);
      return;
    }
    selectOrg({ server: parsedInvite.server, orgId: parsedInvite.orgId });
    setInviteLink("");
    onJoined();
  };

  const connectCompanyAddress = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const trimmed = companyAddress.trim();
    if (!trimmed) return;
    setConnectingCompany(true);
    setCompanyError(null);
    const failure = await onAddServer(trimmed);
    setConnectingCompany(false);
    if (failure) {
      setCompanyError(failure);
      return;
    }
    setCompanyAddress("");
    setCompanySetupOpen(false);
  };

  return (
    <div className="space-y-5">
      <section className="overflow-hidden rounded-xl border border-border/80 bg-card shadow-xs">
        <div className="border-b border-border/60 bg-muted/20 px-6 py-5">
          <div className="flex items-start gap-3.5">
            <div className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-lg border border-border/80 bg-background text-foreground shadow-2xs">
              <Building2 className="size-4.5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold tracking-tight text-foreground">
                  Set up or join an organisation
                </h2>
                {isAdmin ? <Badge variant="outline" className="text-[11px]">Admin</Badge> : null}
              </div>
              <p className="mt-1 max-w-2xl text-sm leading-5 text-muted-foreground">
                Centralise your team's bots, workflows and apps with role-based access and live activity visibility, while keeping personal work private.
              </p>
            </div>
          </div>
        </div>

        <div className="grid divide-y divide-border/60 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {ENTERPRISE_PILLARS.map(({ icon: Icon, title, description }) => (
            <div key={title} className="flex items-start gap-3 px-5 py-4">
              <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-muted/70 text-muted-foreground">
                <Icon className="size-3.5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-medium text-foreground">{title}</div>
                <p className="mt-0.5 text-xs leading-4.5 text-muted-foreground">{description}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="flex flex-col justify-between rounded-xl border border-border/80 bg-card p-6 shadow-xs">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex size-9 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
                <Building2 className="size-4" aria-hidden="true" />
              </span>
              <Badge variant="secondary" className="text-[11px]">New workspace</Badge>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-foreground">Create an organisation</h3>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                Start a new shared workspace for your team on Nora Cloud or a dedicated company server. You will automatically become the Owner.
              </p>
            </div>
          </div>
          <div className="mt-5 border-t border-border/60 pt-4">
            <Button type="button" size="sm" className="w-full justify-between" onClick={onCreateOpen}>
              <span>Create organisation</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        </section>

        <section className="flex flex-col justify-between overflow-hidden rounded-xl border border-border/80 bg-card shadow-xs">
          <form onSubmit={(event) => void submitInvite(event)} className="flex flex-1 flex-col justify-between p-6">
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex size-9 items-center justify-center rounded-lg border border-border/80 bg-muted/50 text-foreground">
                  <Link2 className="size-4" aria-hidden="true" />
                </span>
                <Badge variant="outline" className="text-[11px]">Invitation</Badge>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-foreground">Join with an invitation</h3>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  Paste the invitation link shared by your team administrator{accountName ? ` to join as ${accountName}` : ""}.
                </p>
              </div>

              <div className="space-y-2">
                <Input
                  value={inviteLink}
                  disabled={joining || pending}
                  aria-label="Organisation invitation link"
                  placeholder="Paste your invitation link here"
                  onChange={(event) => { setInviteLink(event.target.value); setJoinError(null); }}
                />
                {parsedInvite ? (
                  <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3 py-2 text-xs text-foreground">
                    <CheckCircle2 className="size-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
                    <span className="truncate">
                      Invitation ready for <span className="font-medium">{inviteWorkspaceLabel}</span>
                    </span>
                  </div>
                ) : null}
                {joinError ? (
                  <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                    <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                    <span>{joinError}</span>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="mt-5 border-t border-border/60 pt-4">
              <Button
                type="submit"
                size="sm"
                variant="outline"
                className="w-full justify-between"
                disabled={joining || pending || !inviteLink.trim()}
              >
                <span>{joining ? "Joining organisation…" : "Join organisation"}</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
          </form>

          {!isAdmin ? (
            <div className="border-t border-border/60 bg-muted/20 px-6 py-3.5">
              <button
                type="button"
                aria-expanded={companySetupOpen}
                onClick={() => { setCompanySetupOpen((open) => !open); setCompanyError(null); }}
                className="flex w-full items-center justify-between gap-2 text-left text-xs font-medium text-muted-foreground transition hover:text-foreground"
              >
                <span>Managed by your IT department?</span>
                {companySetupOpen ? <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" /> : <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" />}
              </button>
              {companySetupOpen ? (
                <div className="mt-3 space-y-2.5">
                  <p className="text-xs leading-5 text-muted-foreground">
                    If your company runs a dedicated Nora workspace, enter the address provided by your administrator to connect.
                  </p>
                  <form className="flex flex-wrap items-center gap-2" onSubmit={(event) => void connectCompanyAddress(event)}>
                    <Input
                      value={companyAddress}
                      disabled={connectingCompany || pending}
                      placeholder="nora.yourcompany.com"
                      aria-label="Company workspace address"
                      className="h-8 min-w-[220px] flex-1 bg-background text-xs"
                      onChange={(event) => { setCompanyAddress(event.target.value); setCompanyError(null); }}
                    />
                    <Button type="submit" variant="outline" size="sm" disabled={connectingCompany || pending || !companyAddress.trim()}>
                      {connectingCompany ? "Connecting…" : "Connect"}
                    </Button>
                  </form>
                  {companyError ? (
                    <div role="alert" className="flex items-start gap-2 text-xs text-destructive">
                      <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                      <span>{companyError}</span>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
