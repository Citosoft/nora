import { useState, type FormEvent } from "react";
import { AlertCircle, ArrowRight, Building2, Cloud, Server, ShieldCheck } from "lucide-react";
import { useAccount } from "@/components/app/hooks/useAccount";
import { useOrganizationPorts } from "@/components/app/hooks/useOrganizationPorts";
import { organizationInitials } from "@/components/app/logic/organizations/orgSelection";
import { OrgModalFrame } from "./OrgModalFrame";
import type { OrgCreateDialogProps } from "@/components/app/types/organizations.types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DialogBody, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { ORG_LIMITS } from "@shared/org-server/constants";
import { parseServerAddress } from "@shared/org-server/serverTokens";

const CONNECT_NEW_SERVER_VALUE = "__connect_new__";

export function OrgCreateDialog({ open, servers, defaultServer, onClose, onCreated }: OrgCreateDialogProps) {
  const account = useAccount();
  const { request, run } = useOrganizationPorts();
  const cloudServer = servers.find((entry) => entry.isNoraCloud) ?? servers[0] ?? null;
  const customServers = servers.filter((entry) => !entry.isNoraCloud);
  const defaultIsCustom = customServers.some((entry) => entry.origin === defaultServer);

  const [name, setName] = useState("");
  const [hosting, setHosting] = useState<"cloud" | "company">(defaultIsCustom ? "company" : "cloud");
  const [customChoice, setCustomChoice] = useState<string>(
    defaultIsCustom ? defaultServer : (customServers[0]?.origin ?? CONNECT_NEW_SERVER_VALUE)
  );
  const [newServerAddress, setNewServerAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const needsNewAddress = hosting === "company" && (customServers.length === 0 || customChoice === CONNECT_NEW_SERVER_VALUE);
  const trimmedName = name.trim();
  const initials = organizationInitials(trimmedName);
  const ownerName = account.status === "signed-in" ? account.user.name : null;

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!trimmedName) {
      setError("Enter a name for your organisation.");
      return;
    }

    let targetOrigin = cloudServer?.origin ?? defaultServer;
    if (hosting === "company") {
      if (needsNewAddress) {
        const parsedOrigin = parseServerAddress(newServerAddress);
        if (!parsedOrigin) {
          setError("Enter the company server address from your IT team (for example nora.yourcompany.com).");
          return;
        }
        setBusy(true);
        setError(null);
        const added = await request({ kind: "add-server", server: newServerAddress.trim() });
        if (!added.ok) {
          setBusy(false);
          setError(added.message);
          return;
        }
        targetOrigin = parsedOrigin;
      } else {
        targetOrigin = customChoice;
      }
    }

    setBusy(true);
    setError(null);
    const outcome = await run(targetOrigin, { kind: "create-org", input: { name: trimmedName } });
    setBusy(false);
    if (!outcome.ok) {
      setError(outcome.message);
      return;
    }
    setName("");
    setNewServerAddress("");
    onCreated({ server: targetOrigin, orgId: outcome.value.org.id });
    onClose();
  };

  return (
    <OrgModalFrame
      open={open}
      busy={busy}
      icon={Building2}
      eyebrow="New workspace"
      title="Create organisation"
      description="Configure a shared workspace for your team's bots, workflows and apps."
      widthClassName="w-[min(36rem,calc(100vw-2rem))]"
      onClose={onClose}
    >
      <form onSubmit={(event) => void submit(event)} className="flex min-h-0 flex-1 flex-col">
        <DialogBody className="space-y-5 px-6 py-5">
          <div className="flex items-center gap-3.5 rounded-xl border border-border/70 bg-muted/20 px-4 py-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-sm font-semibold tracking-wide text-primary">
              {initials || <Building2 className="size-4.5" aria-hidden="true" />}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold text-foreground">
                {trimmedName || "Your organisation"}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <span>{ownerName ? `${ownerName} · Owner` : "You will be assigned as Owner"}</span>
                <span>·</span>
                <span>{hosting === "cloud" ? (cloudServer?.name ?? "Nora Cloud") : "Dedicated server"}</span>
              </div>
            </div>
          </div>

          <label className="block space-y-1.5 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-foreground">Organisation name</span>
              <span className="text-[11px] tabular-nums text-muted-foreground">
                {name.length}/{ORG_LIMITS.orgNameMaxLength}
              </span>
            </div>
            <Input
              autoFocus
              value={name}
              maxLength={ORG_LIMITS.orgNameMaxLength}
              disabled={busy}
              placeholder="Acme Operations"
              onChange={(event) => { setName(event.target.value); setError(null); }}
            />
          </label>

          <fieldset className="space-y-2.5" disabled={busy}>
            <legend className="text-sm font-medium text-foreground">Deployment</legend>
            <div role="radiogroup" aria-label="Organisation deployment" className="grid gap-2.5">
              <button
                type="button"
                role="radio"
                aria-checked={hosting === "cloud"}
                onClick={() => { setHosting("cloud"); setError(null); }}
                className={[
                  "flex items-start gap-3.5 rounded-xl border p-3.5 text-left transition",
                  hosting === "cloud"
                    ? "border-primary bg-primary/[0.04] shadow-2xs"
                    : "border-border/70 bg-background/60 hover:border-border hover:bg-muted/20"
                ].join(" ")}
              >
                <span
                  aria-hidden="true"
                  className={[
                    "mt-1 flex size-4 shrink-0 items-center justify-center rounded-full border transition",
                    hosting === "cloud" ? "border-primary bg-primary" : "border-muted-foreground/40 bg-background"
                  ].join(" ")}
                >
                  {hosting === "cloud" ? <span className="size-1.5 rounded-full bg-primary-foreground" /> : null}
                </span>
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
                  <Cloud className="size-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
                    <span>{cloudServer?.name ?? "Nora Cloud"}</span>
                    <Badge variant="secondary" className="text-[11px]">Recommended</Badge>
                  </span>
                  <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
                    Managed by Nora. Instant provisioning, automatic updates and zero infrastructure setup.
                  </span>
                </span>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={hosting === "company"}
                onClick={() => { setHosting("company"); setError(null); }}
                className={[
                  "flex items-start gap-3.5 rounded-xl border p-3.5 text-left transition",
                  hosting === "company"
                    ? "border-primary bg-primary/[0.04] shadow-2xs"
                    : "border-border/70 bg-background/60 hover:border-border hover:bg-muted/20"
                ].join(" ")}
              >
                <span
                  aria-hidden="true"
                  className={[
                    "mt-1 flex size-4 shrink-0 items-center justify-center rounded-full border transition",
                    hosting === "company" ? "border-primary bg-primary" : "border-muted-foreground/40 bg-background"
                  ].join(" ")}
                >
                  {hosting === "company" ? <span className="size-1.5 rounded-full bg-primary-foreground" /> : null}
                </span>
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-muted/60 text-muted-foreground">
                  <Server className="size-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-foreground">Dedicated company server</span>
                  <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
                    Private deployment hosted and controlled by your organisation's IT or security team.
                  </span>
                </span>
              </button>
            </div>
          </fieldset>

          {hosting === "company" ? (
            <div className="space-y-3 rounded-xl border border-border/70 bg-muted/20 p-4">
              {customServers.length > 0 ? (
                <label className="block space-y-1.5 text-sm">
                  <span className="font-medium text-foreground">Select server</span>
                  <Select
                    aria-label="Company server"
                    value={customChoice}
                    disabled={busy}
                    onChange={(event) => { setCustomChoice(event.target.value); setError(null); }}
                  >
                    {customServers.map((entry) => (
                      <option key={entry.origin} value={entry.origin}>
                        {entry.name} ({entry.origin})
                      </option>
                    ))}
                    <option value={CONNECT_NEW_SERVER_VALUE}>Connect a new company server…</option>
                  </Select>
                </label>
              ) : null}

              {needsNewAddress ? (
                <label className="block space-y-1.5 text-sm">
                  <span className="font-medium text-foreground">Company server address</span>
                  <div className="flex items-center overflow-hidden rounded-md border border-input bg-background focus-within:ring-1 focus-within:ring-ring">
                    <span className="select-none border-r border-border/70 bg-muted/40 px-2.5 py-2 font-mono text-xs text-muted-foreground">
                      https://
                    </span>
                    <input
                      type="text"
                      value={newServerAddress}
                      disabled={busy}
                      placeholder="nora.yourcompany.com"
                      aria-label="Company server address"
                      className="h-9 min-w-0 flex-1 bg-transparent px-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none disabled:opacity-50"
                      onChange={(event) => { setNewServerAddress(event.target.value); setError(null); }}
                    />
                  </div>
                  <span className="block text-xs text-muted-foreground">
                    Enter the hostname provisioned by your IT team.
                  </span>
                </label>
              ) : null}
            </div>
          ) : null}

          <div className="flex items-start gap-2.5 rounded-lg border border-border/60 bg-muted/20 px-3.5 py-2.5 text-xs leading-5 text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <span>
              Each member's personal conversations and connected accounts stay private on their own device.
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
          <Button type="submit" className="gap-1.5" disabled={busy || !trimmedName || (needsNewAddress && !newServerAddress.trim())}>
            <span>{busy ? "Creating…" : "Create organisation"}</span>
            {!busy ? <ArrowRight className="size-3.5" aria-hidden="true" /> : null}
          </Button>
        </DialogFooter>
      </form>
    </OrgModalFrame>
  );
}
