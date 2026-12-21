import { useKnownProviderConnection } from "@/components/app/hooks/useKnownProviderConnection";
import { ProviderAccountActionButton, ProviderAccountStatus } from "@/components/app/panels/settings/ProviderAccountStatus";
import { ToggleButton } from "@/components/app/panels/settings/settingsUi";
import { AgentToolIcon } from "@/components/app/shared/Tooling";
import type { ProviderListRowProps } from "@/components/app/types/providerList.types";

export function ProviderListRow({ tool, accountView, loginMethods, connecting, onToggle, onSignIn }: ProviderListRowProps) {
  const knownConnection = useKnownProviderConnection(tool.id, "local");
  const connection = accountView?.status === "ready" ? accountView.connection : knownConnection;
  return <li className="flex items-center gap-4 border-b border-border/60 py-4 last:border-0">
    <AgentToolIcon connection={connection} toolId={tool.id} label={tool.label} className="size-9" />
    <div className="min-w-0 flex-1">
      <div className="font-medium text-foreground">{tool.label}</div>
      {!tool.enabled ? <p className="text-sm text-muted-foreground">Enable {tool.label} to check its sign-in.</p>
        : accountView ? <ProviderAccountStatus providerLabel={tool.label} view={accountView} loginMethods={loginMethods} onSignIn={onSignIn} hideAction />
        : <p role="status" className="text-sm text-muted-foreground">{connecting ? `Connecting ${tool.label}…`
          : `Nora couldn't find ${tool.label}'s runtime. If it needs a separate ACP adapter, install that, then refresh.`}</p>}
    </div>
    <div className="flex shrink-0 items-center gap-2">
      {tool.enabled && accountView && (
        <ProviderAccountActionButton providerLabel={tool.label} view={accountView} loginMethods={loginMethods} onSignIn={onSignIn} actionClassName="h-[38px]" />
      )}
      <div className="w-[124px] shrink-0">
        <ToggleButton checked={tool.enabled} onChange={onToggle} label={tool.enabled ? "Enabled" : "Disabled"} accessibleName={`Enable ${tool.label}`} />
      </div>
    </div>
  </li>;
}
