import { useEffect, useRef, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { useProviderAccounts } from "@/components/app/hooks/useProviderAccounts";
import { checkoutModelCatalog, nativeProviderKey } from "@/components/app/logic/modelCatalogStore";
import { connectWorkAccount, localProvider, workProviders } from "@/components/app/logic/workSetup";
import { AgentToolIcon } from "@/components/app/shared/Tooling";
import type { SetupStep, WorkProvider, WorkSetupProps } from "@/components/app/types/workSetup.types";
import { Button } from "@/components/ui/button";

const steps = {
  download: ["Downloading and verifying…", "Nora couldn’t finish the download. Check your connection and available storage, then try again."],
  check: ["Checking your account…", "Nora couldn’t check this account. Try again or choose another account."],
  login: ["Finish signing in through your browser. Nora will continue automatically.", "Sign-in didn’t finish. Try again and complete the steps in your browser."],
  models: ["Checking available models…", "Nora couldn’t find a usable model. Check your connection and account access, then try again."],
  save: ["Saving your choice…", "Nora couldn’t save your choice. Please try again."]
} satisfies Record<SetupStep, [string, string]>;

export function WorkSetup({ onDone, alternateLabel = "Skip for now" }: WorkSetupProps) {
  const { boot, request, store } = useNativeRuntimePorts();
  const accounts = useProviderAccounts(workProviders, "local");
  const active = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState<WorkProvider | null>(null);
  const [step, setStep] = useState<SetupStep>("check");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  async function connect(kind: WorkProvider) {
    if (active.current) return;
    const attempt = new AbortController();
    active.current = attempt;
    setBusy(kind);
    setError(null);
    let current: SetupStep = "check";
    try {
      await connectWorkAccount(kind, {
        signal: attempt.signal, providers: boot.providers, preferred: boot.personalization.threadModel,
        progress(next) { current = next; setStep(next); },
        async install(provider) { return (await request({ kind: "install-provider", provider })).providers; },
        read: accounts.read, login: accounts.login,
        async catalog(provider) {
          const personal = boot.workspaces.find((entry) => entry.kind === "personal");
          if (!personal) throw new Error("Personal workspace unavailable");
          const catalog = checkoutModelCatalog({ client: store.client, workspace: personal.workspace });
          await catalog.load(provider, true);
          return catalog.get(nativeProviderKey(provider));
        },
        async save(model) { await request({ kind: "set-thread-model", model }); }
      });
      if (!attempt.signal.aborted) onDone();
    } catch {
      if (!attempt.signal.aborted) setError(steps[current][1]);
    } finally {
      if (active.current === attempt) { active.current = null; setBusy(null); }
    }
  }

  return <section aria-label="AI account" className="mx-auto w-full max-w-md space-y-5 py-6">
    <header className="space-y-2">
      <h2 className="text-xl font-semibold">Which account would you like to use?</h2>
      <p className="text-sm text-muted-foreground">Choose one for new chats. Nora downloads and verifies any missing software. If you’re already signed in, you’re ready to go.</p>
    </header>
    <div className="space-y-3">
      {workProviders.map((kind) => {
        const label = kind === "claude" ? "Claude" : "ChatGPT";
        const view = accounts.views.get(kind);
        const account = view?.status === "ready" && view.account.state === "signed-in" ? view.account : null;
        const installed = localProvider(boot.providers, kind);
        return <Button key={kind} variant="outline" className="h-auto w-full justify-start gap-3 px-4 py-3 text-left"
          disabled={!!busy} onClick={() => void connect(kind)}>
          <AgentToolIcon toolId={kind} label="" className="size-6" />
          <span className="min-w-0 flex-1">
            <span className="block">{account ? "Use" : "Continue with"} {label}</span>
            <span className="block truncate text-xs font-normal text-muted-foreground">
              {account ? [account.method, account.label].filter(Boolean).join(" · ") : installed ? "Ready to connect" : "Includes a download"}
            </span>
          </span>
          {busy === kind && <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" />}
        </Button>;
      })}
    </div>
    {busy && <p role="status" className="text-sm">{steps[step][0]}</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <Button variant="ghost" disabled={busy !== null && step === "save"} onClick={() => {
      active.current?.abort();
      onDone();
    }}>{alternateLabel}</Button>
  </section>;
}
