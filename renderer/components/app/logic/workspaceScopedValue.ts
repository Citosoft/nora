/**
 * Returns the cached value only when its scope key matches the active scope,
 * preventing stale workspace or integration state from leaking across switches
 * before async refreshes resolve.
 */
export function readWorkspaceScopedValue<T>(
  entry: { scopeKey: string; value: T } | null,
  activeScopeKey: string | null
): T | null {
  if (!entry || !activeScopeKey || entry.scopeKey !== activeScopeKey) {
    return null;
  }
  return entry.value;
}
