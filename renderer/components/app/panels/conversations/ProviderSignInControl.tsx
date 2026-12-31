import { Check, LoaderCircle } from "lucide-react";
import { useProviderSignIn } from "@/components/app/hooks/useProviderSignIn";
import { ProviderSignInButton } from "@/components/app/panels/settings/ProviderSignInButton";
import type { ProviderSignInControlProps } from "@/components/app/types/providerAccount.types";

/** Signs in to one provider in place, showing its progress and what went wrong. */
export function ProviderSignInControl({ provider, className, buttonClassName }: ProviderSignInControlProps) {
  const { state, loginMethods, signIn } = useProviderSignIn(provider);
  return <div className={className}>
    {state.status === "needed"
      ? <ProviderSignInButton providerLabel={provider.label} label="Sign in" loginMethods={loginMethods} className={buttonClassName} onSignIn={(methodId) => void signIn(methodId)} />
      : <span role="status" className="flex min-h-8 items-center gap-1.5 text-xs text-muted-foreground">{state.status === "signing-in"
        ? <><LoaderCircle className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />Finish in your browser…</>
        : <><Check className="size-3.5" aria-hidden="true" />Signed in</>}</span>}
    {state.status === "needed" && state.error && <p role="alert" className="mt-1 text-xs text-destructive">{state.error}</p>}
  </div>;
}
