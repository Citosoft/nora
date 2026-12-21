import type { ProviderConnectionKind } from "@shared/types/provider/account.types";

const knownConnections = new Map<string, ProviderConnectionKind>();
const listeners = new Set<() => void>();

function connectionKey(kind: string, instanceId: string): string {
  return `${kind}:${instanceId}`;
}

function notify(): void {
  for (const listener of [...listeners]) {
    try { listener(); } catch { /* Observer failure must not break connection cache updates. */ }
  }
}

/**
 * Remembers the most recently observed connection kind (`subscription` or `api`) for a provider instance.
 * Calling with `"unknown"` or `undefined` clears the entry when an authoritative read reports unknown/signed-out.
 */
export function recordKnownProviderConnection(
  kind: string,
  instanceId: string,
  connection: ProviderConnectionKind | undefined
): void {
  const key = connectionKey(kind, instanceId);
  const next = connection === "subscription" || connection === "api" ? connection : undefined;
  const previous = knownConnections.get(key);
  if (previous === next) return;
  if (next) knownConnections.set(key, next);
  else knownConnections.delete(key);
  notify();
}

export function getKnownProviderConnection(kind: string, instanceId = "local"): ProviderConnectionKind | undefined {
  return knownConnections.get(connectionKey(kind, instanceId));
}

export function subscribeKnownProviderConnections(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function resetKnownProviderConnectionsForTests(): void {
  knownConnections.clear();
}
