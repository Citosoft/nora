import { completesSignIn, providerAccountViewFromRead } from "@/components/app/logic/providerAccountView";
import type { ProviderAccountView, ProviderSignInAttempt, ProviderSignInDependencies, ProviderSignInResult } from "@/components/app/types/providerAccount.types";

const SIGN_IN_POLL_MS = 3_000;
const SIGN_IN_TIMEOUT_MS = 3 * 60_000;
export const ACCOUNT_READ_FAILED: ProviderAccountView = { status: "error", message: "The provider runtime could not be reached. Check its configuration and refresh." };

/** Starts a browser sign-in, which completes outside Nora, and re-reads the account until it ends or runs out of time. */
export async function runProviderSignIn({ call, openUrl, wait, now }: ProviderSignInDependencies, { before, methodId, isCurrent }: ProviderSignInAttempt): Promise<ProviderSignInResult> {
  try {
    const started = await call(methodId === undefined ? { kind: "login" } : { kind: "login", methodId });
    if (started.kind === "unavailable" || started.kind === "account") {
      const view = providerAccountViewFromRead(started);
      return { finished: completesSignIn(undefined, view), view };
    }
    if (isCurrent() && started.kind === "login") await openUrl(started.authorizationUrl);
  } catch {
    return { finished: false, view: { status: "error", message: "Sign-in could not be started. Check the provider and try again." } };
  }
  const deadline = now() + SIGN_IN_TIMEOUT_MS;
  let view = ACCOUNT_READ_FAILED;
  while (isCurrent() && now() < deadline) {
    await wait(SIGN_IN_POLL_MS);
    if (!isCurrent()) break;
    view = await call({ kind: "read" }).then(providerAccountViewFromRead, () => ACCOUNT_READ_FAILED);
    if (completesSignIn(before, view)) return { finished: true, view };
    if (view.status === "ready" && view.login === "failed") {
      return { finished: false, view: { status: "error", message: "Sign-in didn’t finish. Try again and complete the steps in your browser." } };
    }
  }
  return { finished: false, view };
}
