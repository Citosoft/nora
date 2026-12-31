import { NORA_PROVIDER_KIND } from "@shared/providers/providerKinds";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";
import type { SignInNeedInput } from "@/components/app/types/providerAccount.types";

/**
 * The provider a failed thread needs signing in. A chat has no provider of its own: its bots answer from work threads, so
 * the newest one that failed this way says which. Null when signing in is not the problem or the provider has gone.
 */
export function providerNeedingSignIn({ failure, binding, workThreads, providers }: SignInNeedInput): NativeProvider | null {
  if (failure?.code !== "authentication") return null;
  const thread = workThreads.find((entry) => entry.latestRun?.failure?.code === "authentication");
  const wanted = binding && binding.kind !== NORA_PROVIDER_KIND ? binding : thread ? { kind: thread.providerKind, instanceId: thread.instanceId } : null;
  return providers.find((entry) => entry.kind === wanted?.kind && entry.instanceId === wanted.instanceId) ?? null;
}
