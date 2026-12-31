import type { RemoteProviderUsage } from "@shared/types/remote-access/runtimeApi.types";
import type { ProviderKind } from "@shared/types/provider/providerKind.types";
import type { UsageTone } from "@shared/types/usage.types";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";

export type UsageWindow = RemoteProviderUsage["windows"][number];

/** One limit as it is drawn: how full it is, how urgent that is, and when it starts again. */
export interface UsageMeter {
  id: string;
  label: string;
  percentUsed: number;
  tone: UsageTone;
  resets: string;
}

/** Where usage is read from; passed only for computers that offer it. */
export interface UsageSource {
  session: RuntimeSession;
  runtimeId: string;
}

export interface ProviderUsageLinkProps {
  source: UsageSource;
  kind: ProviderKind;
  /** Called before leaving for the full usage screen. */
  onOpen: () => void;
}
