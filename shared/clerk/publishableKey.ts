/**
 * The Clerk instance's Frontend API origin, which a publishable key encodes as base64("<frontend-api-host>$"). It is
 * both the `iss` of the instance's session tokens and where a page loads Clerk's script from.
 */
export function clerkFrontendOrigin(publishableKey: string): string {
  const match = /^pk_(?:test|live)_(.+)$/.exec(publishableKey);
  if (match?.[1] === undefined) throw new Error("Invalid Clerk publishable key");
  const decoded = atob(match[1].replace(/-/g, "+").replace(/_/g, "/"));
  if (!decoded.endsWith("$")) throw new Error("Invalid Clerk publishable key");
  const host = decoded.slice(0, -1);
  if (!/^[a-z0-9.-]+$/i.test(host)) throw new Error("Invalid Clerk publishable key");
  return `https://${host}`;
}
