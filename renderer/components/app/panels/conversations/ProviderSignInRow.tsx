import { AgentToolIcon } from "@/components/app/shared/Tooling";
import type { ProviderSignInRowProps } from "@/components/app/types/providerAccount.types";
import { ProviderSignInControl } from "./ProviderSignInControl";

/** One provider to sign in to during setup. */
export function ProviderSignInRow({ provider }: ProviderSignInRowProps) {
  return <li className="flex min-h-9 items-center justify-between gap-3">
    <span className="flex min-w-0 items-center gap-2 text-sm"><AgentToolIcon toolId={provider.kind} label="" className="size-4" /><span className="truncate">{provider.label}</span></span>
    <ProviderSignInControl provider={provider} className="flex flex-col items-end text-right" />
  </li>;
}
