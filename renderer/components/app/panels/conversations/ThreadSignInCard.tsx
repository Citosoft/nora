import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { useRemoteHost } from "@/components/app/hooks/useRemoteHost";
import { useProviderSignIn } from "@/components/app/hooks/useProviderSignIn";
import { AgentSignInDialog } from "@/components/app/dialogs/AgentSignInDialog";
import { ProviderSignInButton } from "@/components/app/panels/settings/ProviderSignInButton";
import type { RemoteSignInCardProps, ThreadSignInCardFrameProps, ThreadSignInCardProps } from "@/components/app/types/providerAccount.types";
import { Button } from "@/components/ui/button";

function CardFrame({ title, detail, error, signedIn, action, onRetry, retryDisabled, onOpenSettings }: ThreadSignInCardFrameProps) {
  return <section aria-label={title} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3 text-sm">
    <div role="status" className="min-w-0 flex-1 basis-60 space-y-0.5">
      <p className="font-medium">{title}</p>
      <p className="text-xs text-muted-foreground">{detail}</p>
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    </div>
    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
      {onOpenSettings && !signedIn && <Button type="button" size="sm" variant="ghost" className="text-[11.5px]" onClick={onOpenSettings}>Provider settings</Button>}
      {onRetry && <Button type="button" size="sm" variant={signedIn ? "default" : "ghost"} className="text-[11.5px]" disabled={retryDisabled} onClick={onRetry}>Retry message</Button>}
      {action}
    </div>
  </section>;
}

function LocalSignInCard(props: ThreadSignInCardProps) {
  const { provider } = props;
  const { state, loginMethods, signIn } = useProviderSignIn(provider);
  const signedIn = state.status === "signed-in";
  return <CardFrame {...props} signedIn={signedIn}
    title={signedIn ? `Signed in to ${provider.label}` : `${provider.label} needs you to sign in`}
    detail={signedIn ? props.onRetry ? "Retry your message to carry on." : "You can carry on."
      : state.status === "signing-in" ? "Finish signing in through your browser. Nora will notice when you’re done." : "Your message wasn’t answered. Sign in, then retry it."}
    error={state.status === "needed" ? state.error : null}
    action={state.status === "needed" ? <ProviderSignInButton providerLabel={provider.label} label="Sign in" loginMethods={loginMethods} onSignIn={(methodId) => void signIn(methodId)} />
      : state.status === "signing-in" ? <LoaderCircle className="size-4 text-muted-foreground motion-safe:animate-spin" aria-hidden="true" /> : undefined} />;
}

/** Another computer's provider is signed in there, through the dialog that brings its sign-in page here. */
function RemoteSignInCard({ computer, ...props }: RemoteSignInCardProps) {
  const { provider } = props;
  const [open, setOpen] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  return <>
    <CardFrame {...props} onOpenSettings={undefined} signedIn={signedIn}
      title={signedIn ? `Signed in to ${provider.label} on ${computer.name}` : `${provider.label} needs you to sign in on ${computer.name}`}
      detail={signedIn ? "Retry your message to carry on." : "Your message wasn’t answered. Sign in from here, then retry it."}
      action={signedIn ? undefined : <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>Sign in</Button>} />
    {open && <AgentSignInDialog computer={computer} agent={provider} onSignedIn={() => setSignedIn(true)} onClose={() => setOpen(false)} />}
  </>;
}

/** Takes the place of a thread's failure line when its provider is signed out, so it can be put right without leaving. */
export function ThreadSignInCard(props: ThreadSignInCardProps) {
  const remoteHost = useRemoteHost();
  return remoteHost ? <RemoteSignInCard {...props} computer={remoteHost} /> : <LocalSignInCard {...props} />;
}
