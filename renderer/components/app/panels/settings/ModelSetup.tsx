import { WorkSetup } from "../personalization/WorkSetup";
import { useExperience } from "@/components/app/hooks/useExperience";
import { localProvider, workProviders } from "@/components/app/logic/workSetup";
import { useState } from "react";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { useProviderAccounts } from "@/components/app/hooks/useProviderAccounts";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { Button } from "@/components/ui/button";
import type { ModelSetupProps } from "@/components/app/types/providerList.types";
import { ProviderAccountStatus } from "./ProviderAccountStatus";

export function ModelSetup({ onOpenAdvanced }: ModelSetupProps = {}) {
  const { boot } = useNativeRuntimePorts();
  const work = useExperience() === "work";
  const [dismissed, setDismissed] = useState(false);
  if (work && !boot.personalization.threadModel && !dismissed) return <WorkSetup alternateLabel="More options" onDone={() => setDismissed(true)} />;
  return <ProviderConnections onOpenAdvanced={onOpenAdvanced} />;
}

function ProviderConnections({ onOpenAdvanced }: ModelSetupProps) {
  const { boot, request } = useNativeRuntimePorts();
  const accounts = useProviderAccounts(workProviders, "local");
  const [installing, setInstalling] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function install(provider: typeof workProviders[number]) {
    setError(null);
    setInstalling(provider);
    try { await request({ kind: "install-provider", provider }); }
    catch (cause) { setError(readIpcErrorMessage(cause, "Download failed. Please try again.")); }
    finally { setInstalling(null); }
  }
  return <section aria-label="Connect a model" className="my-4 rounded-lg border bg-card p-5">
    <div className="flex items-start justify-between gap-4">
      <div>
        <h2 className="text-lg font-semibold">Connect a model</h2>
        <p className="mt-1 text-sm text-muted-foreground">Choose one to get started. Nora checks the download before installing it. Sign in with your own account.</p>
      </div>
      {onOpenAdvanced && (
        <Button variant="outline" size="sm" className="shrink-0" onClick={onOpenAdvanced}>
          Advanced
        </Button>
      )}
    </div>
    {workProviders.map((kind) => {
      const label = kind === "claude" ? "Claude" : "Codex";
      const installed = localProvider(boot.providers, kind);
      const view = accounts.views.get(kind);
      return <div key={kind} className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4 text-sm">
        <strong>{label}</strong>
        {!installed ? <Button variant="outline" disabled={!!installing} aria-label={`Download ${label}`} onClick={() => void install(kind)}>
          {installing === kind ? "Downloading and verifying…" : "Download"}
        </Button> : view?.status === "ready" && view.account.state === "signed-in" ?
          <span role="status" className="text-muted-foreground">{view.account.label ? `Connected as ${view.account.label}` : "Connected"}</span> : view ? <ProviderAccountStatus providerLabel={label} view={view} loginMethods={accounts.loginMethods.get(kind) ?? []}
          onSignIn={(method) => void accounts.signIn(kind, method)} /> : <span role="status">Checking account…</span>}
      </div>;
    })}
    {error && <p className="mt-3 text-sm text-destructive" role="alert">{error}</p>}
  </section>;
}
