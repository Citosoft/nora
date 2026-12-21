import { useState, type FormEvent } from "react";
import { Cloud, Plus, RefreshCw, Server, Trash2 } from "lucide-react";
import { SettingsCard, SettingsCardRow } from "@/components/app/panels/settings/settingsUi";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { OrgServersPanelProps } from "@/components/app/types/organizations.types";
import type { OrgServerView } from "@shared/types/org-server/gateway.types";

function statusLabel(server: OrgServerView): string {
  switch (server.status) {
    case "ready": {
      const count = server.orgs.length;
      return count === 1 ? "Connected · 1 organisation" : `Connected · ${count} organisations`;
    }
    case "loading": return "Connecting…";
    case "signed-out": return "Sign in required";
    case "error": return server.error ?? "Could not reach server";
  }
}

export function OrgServersPanel({ servers, pending, onAddServer, onRemoveServer, onRefresh }: OrgServersPanelProps) {
  const [address, setAddress] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [removingOrigin, setRemovingOrigin] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const add = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const trimmed = address.trim();
    if (!trimmed) return;
    setSubmitting(true);
    setError(null);
    const failure = await onAddServer(trimmed);
    setSubmitting(false);
    if (failure) {
      setError(failure);
      return;
    }
    setAddress("");
  };

  const remove = async (origin: string): Promise<void> => {
    setRemovingOrigin(origin);
    setError(null);
    const failure = await onRemoveServer(origin);
    setRemovingOrigin(null);
    if (failure) setError(failure);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-medium text-foreground">Connected servers</h3>
            <Badge variant="outline" className="text-[11px]">Admin</Badge>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Manage Nora Cloud and any private company servers connected to this computer.
          </p>
        </div>
      </div>
      <SettingsCard label="Connected servers">
        {servers.map((server) => (
          <SettingsCardRow
            key={server.origin}
            title={
              <span className="flex items-center gap-2">
                {server.isNoraCloud ? <Cloud className="size-4 text-primary" aria-hidden="true" /> : <Server className="size-4 text-muted-foreground" aria-hidden="true" />}
                <span>{server.name}</span>
                {server.isNoraCloud ? <Badge variant="secondary">Recommended</Badge> : null}
              </span>
            }
            description={
              <span className="block space-y-0.5">
                <span className="block break-all font-mono text-[11px] text-muted-foreground">{server.origin}</span>
                <span className={server.status === "error" ? "block text-xs text-destructive" : "block text-xs text-muted-foreground"}>
                  {statusLabel(server)}
                </span>
              </span>
            }
            control={
              <div className="flex items-center gap-1.5">
                {server.status === "error" ? (
                  <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => void onRefresh()}>
                    <RefreshCw className="size-3.5" aria-hidden="true" />
                    Retry
                  </Button>
                ) : null}
                {!server.isNoraCloud ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8 text-muted-foreground hover:text-destructive"
                    disabled={pending || removingOrigin === server.origin}
                    aria-label={`Remove server ${server.name}`}
                    tooltip="Remove server"
                    onClick={() => void remove(server.origin)}
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </Button>
                ) : null}
              </div>
            }
          />
        ))}
        <div className="px-5 py-4">
          <form className="flex flex-wrap items-center gap-2" onSubmit={(event) => void add(event)}>
            <Input
              value={address}
              disabled={submitting || pending}
              placeholder="Company server address (e.g. nora.yourcompany.com)"
              aria-label="Company server address"
              className="min-w-[220px] flex-1"
              onChange={(event) => { setAddress(event.target.value); setError(null); }}
            />
            <Button type="submit" variant="outline" size="sm" disabled={submitting || pending || !address.trim()}>
              <Plus className="size-3.5" aria-hidden="true" />
              {submitting ? "Connecting…" : "Connect server"}
            </Button>
          </form>
          <p className="mt-2 text-xs text-muted-foreground">
            Connect a private company server managed by your IT team. Nora checks the server before connecting.
          </p>
          {error ? <p role="alert" className="mt-2 text-sm text-destructive">{error}</p> : null}
        </div>
      </SettingsCard>
    </div>
  );
}
