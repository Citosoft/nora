import { providerUsageResponseSchema } from "@shared/remote-access/runtimeApi";
import type { RemoteProviderUsage } from "@shared/types/remote-access/runtimeApi.types";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";
import type { RuntimeApiOptions } from "@main/types/remote-access/http/runtime.types";
import type { ProviderUsageReader } from "@main/types/remote-access/providerUsage.types";
import { RuntimeFailure } from "./failure";

/** One entry per provider that reports usage. The signed-in account and raw provider output stay on this computer. */
export async function readProviderUsage(options: RuntimeApiOptions): Promise<Response> {
  const read = options.providerUsage;
  if (!read) throw new RuntimeFailure("unavailable", "Provider usage is not available on this computer.");
  const configured = options.boot().providers;
  const distinct = configured.filter((provider, index) => configured.findIndex((entry) => entry.kind === provider.kind) === index);
  const providers = await Promise.all(distinct.map((provider) => describeUsage(read, provider, options.now())));
  return Response.json(providerUsageResponseSchema.parse({ providers: providers.filter((entry) => entry !== null) }));
}

async function describeUsage(read: ProviderUsageReader, { kind, label }: NativeProvider, now: number): Promise<RemoteProviderUsage | null> {
  try {
    const info = await read(kind);
    if (!info) return null;
    return { kind, label, status: info.status, notice: info.notice ?? null, fetchedAt: info.fetchedAt,
      windows: info.windows.map(({ id, period, label: name, percentLeft, resetsLabel }) => ({ id, period, label: name, percentLeft, resetsLabel })),
      details: (info.details ?? []).map(({ label: name, value }) => ({ label: name, value })) };
  } catch {
    return { kind, label, status: "error", notice: `Couldn't read ${label} usage on this computer.`, fetchedAt: new Date(now).toISOString(), windows: [], details: [] };
  }
}
