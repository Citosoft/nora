import { ClerkProvider, useAuth, UserButton } from "@clerk/react";
import { WEB_ADMIN_PATH } from "@shared/org-server/webAdmin";
import type { WebAdminConfig } from "@shared/types/org-server/webAdmin.types";
import { LoadFailure } from "@/components/LoadFailure";
import { useLoad } from "@/hooks/useLoad";
import { useOrgClient } from "@/hooks/useOrgClient";
import { CLERK_APPEARANCE } from "@/logic/clerkAppearance";
import { parseRoute, signInPurpose } from "@/logic/routes";
import { loadWebAdminConfig } from "@/logic/webAdminConfig";
import { Console } from "./Console";
import { PlusSignIn } from "./plus/PlusSignIn";
import { SignInScreen } from "./SignInScreen";

const configFailure = (): string => "This page could not be loaded. Check your connection and try again.";

function SessionGate({ config }: { readonly config: WebAdminConfig }) {
  const { isLoaded, sessionId } = useAuth();
  const client = useOrgClient(config.tokenIssuer);
  if (!isLoaded) return <div className="splash" role="status">Loading…</div>;
  if (client === null) {
    const purpose = signInPurpose(parseRoute(window.location.pathname));
    return purpose === "plus" ? <PlusSignIn /> : <SignInScreen serverName={config.serverName} purpose={purpose} />;
  }
  // Keyed so one account's data is never shown to the next one that signs in.
  return <Console key={sessionId} client={client} serverName={config.serverName} billing={config.billing} accountMenu={<UserButton showName />} />;
}

export function AdminApp() {
  const { state, reload } = useLoad(loadWebAdminConfig, configFailure);
  if (state.status === "loading") return <div className="splash" role="status">Loading…</div>;
  if (state.status === "failed") return <div className="splash"><LoadFailure message={state.message} onRetry={reload} /></div>;
  return (
    <ClerkProvider publishableKey={state.value.clerkPublishableKey} telemetry={false} appearance={CLERK_APPEARANCE} afterSignOutUrl={WEB_ADMIN_PATH}
      signInFallbackRedirectUrl={window.location.pathname} signUpFallbackRedirectUrl={window.location.pathname}>
      <SessionGate config={state.value} />
    </ClerkProvider>
  );
}
