import type { ToolUsageInfo } from "@shared/appTypes";
import type { ProviderUsageReader, ProviderUsageReaderDeps } from "@main/types/remote-access/providerUsage.types";
import { createToolUsageInfo } from "@main/agent-usage/toolUsageInfo";

/**
 * Shares each provider's last read for a while, failures included, so phones refreshing or several devices at once cannot
 * push a provider's own usage endpoint into rate limiting. A slow provider (some start a CLI) is answered for at `waitMs`, before
 * the phone's request times out for every provider; its read carries on and serves the next refresh.
 */
export function createProviderUsageReader({ read, now, maxAgeMs, waitMs }: ProviderUsageReaderDeps): ProviderUsageReader {
  const reads = new Map<string, { startedAt: number; result: ReturnType<ProviderUsageReader> }>();
  const latest: ProviderUsageReader = (kind) => {
    const previous = reads.get(kind);
    if (previous && now() - previous.startedAt < maxAgeMs) return previous.result;
    const result = read(kind);
    reads.set(kind, { startedAt: now(), result });
    return result;
  };
  return async (kind) => {
    let timer: NodeJS.Timeout | undefined;
    const slow = new Promise<ToolUsageInfo>((resolve) => {
      timer = setTimeout(() => resolve(createToolUsageInfo({ status: "unavailable", title: kind,
        notice: "Still checking usage. Refresh in a moment.", fetchedAt: new Date(now()).toISOString() })), waitMs);
    });
    try {
      return await Promise.race([latest(kind), slow]);
    } finally {
      clearTimeout(timer);
    }
  };
}
