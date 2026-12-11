import type { BotAccess } from "@shared/types/bots/bots.types";
import type { ProviderPolicy } from "@shared/types/provider/catalog.types";

/**
 * Picks the default permission policy for a bot when none is explicitly configured:
 * - Read-only access prefers a read-only/plan policy before falling back to automatic or first.
 * - Write access defaults to automatic (`auto`), then `edits`, then `full`, then the first available policy.
 */
export function defaultBotPermissionPolicy(
  policies: readonly ProviderPolicy[],
  access: BotAccess = "write"
): ProviderPolicy | null {
  if (!policies.length) return null;
  const preferredPostures = access === "read"
    ? (["readOnly", "plan", "auto"] as const)
    : (["auto", "edits", "full"] as const);
  for (const posture of preferredPostures) {
    const match = policies.find((policy) => policy.posture === posture);
    if (match) return match;
  }
  return policies[0] ?? null;
}
