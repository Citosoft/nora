import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, LoaderCircle } from "lucide-react";
import { noraSystemClient } from "@/components/app/clients/noraSystemClient";
import { useAgentSignIn } from "@/components/app/hooks/useAgentSignIn";
import { SignInCodeForm } from "@/components/app/panels/remote-runtimes/SignInCodeForm";
import { ProjectDialogFrame } from "@/components/app/shared/ProjectDialogFrame";
import type { AgentSignInControl, AgentSignInDialogProps } from "@/components/app/types/remoteAgents.types";
import type { SignInPrompt } from "@shared/types/remote-access/agentAccounts.types";
import { Button } from "@/components/ui/button";

function Progress({ children }: { children: string }) {
  return <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />{children}</p>;
}

function PromptSteps({ prompt, agentLabel, control }: { prompt: SignInPrompt; agentLabel: string; control: AgentSignInControl }) {
  const [copied, setCopied] = useState(false);
  const { userCode } = prompt;
  return <div className="space-y-4">
    {userCode && <div className="space-y-1.5"><p className="text-xs font-medium">Copy this code, then enter it on the sign-in page</p>
      <div className="flex items-center gap-2"><code className="select-all rounded-md border bg-muted/40 px-3 py-2 font-mono text-lg tracking-widest">{userCode}</code>
        <Button type="button" variant="outline" size="sm" onClick={() => { void navigator.clipboard.writeText(userCode).then(() => setCopied(true), () => {}); }}>
          {copied ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}{copied ? "Copied" : "Copy"}</Button></div></div>}
    <Button type="button" onClick={() => void noraSystemClient.openExternalUrl(prompt.url)}><ExternalLink className="size-4" aria-hidden="true" />Open sign-in page</Button>
    {prompt.acceptsCode ? <SignInCodeForm agentLabel={agentLabel} error={control.codeError} onSubmit={control.submitCode} /> : <Progress>Waiting for you to finish in the browser…</Progress>}
  </div>;
}

function SignInBody({ control, agentLabel, computerName }: { control: AgentSignInControl; agentLabel: string; computerName: string }) {
  const { view } = control;
  switch (view.status) {
    case "loading":
    case "starting": return <Progress>{`Asking ${agentLabel} on ${computerName}…`}</Progress>;
    case "choosing": return <div role="group" aria-label="Ways to sign in" className="space-y-2">{view.methods.map((method) =>
      <button type="button" key={method.id} onClick={() => control.choose(method.id)} className="block w-full rounded-md border px-3 py-2.5 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span className="block text-sm font-medium">{method.label}</span><span className="block text-xs text-muted-foreground">{method.description}</span></button>)}</div>;
    case "waiting": return <PromptSteps prompt={view.prompt} agentLabel={agentLabel} control={control} />;
    case "checking": return <Progress>Checking the code…</Progress>;
    case "done": return <p role="status" className="flex items-center gap-2 text-sm"><Check className="size-4 text-emerald-500" aria-hidden="true" />{agentLabel} is signed in on {computerName}.</p>;
    case "failed": return <div className="space-y-3"><p role="alert" className="rounded-md bg-destructive/10 px-3 py-2.5 text-xs leading-5 text-destructive">{view.message}</p>
      <Button type="button" variant="outline" size="sm" onClick={control.restart}>Try again</Button></div>;
  }
}

/** Signs in an agent on another computer with this one's browser. Mount it only while it is open; closing it abandons the sign-in. */
export function AgentSignInDialog({ computer, agent, onClose, onSignedIn }: AgentSignInDialogProps) {
  const control = useAgentSignIn(computer.runtimeId, agent);
  const done = control.view.status === "done";
  useEffect(() => { if (done) onSignedIn?.(); }, [done]);
  return <ProjectDialogFrame open onOpenChange={(open) => { if (!open) onClose(); }} title={`Sign in to ${agent.label} on ${computer.name}`}
    description={`You sign in with this computer's browser. The sign-in is kept only on ${computer.name}.`}>
    <div className="px-5 pb-5"><SignInBody control={control} agentLabel={agent.label} computerName={computer.name} /></div>
    <div className="flex justify-end border-t border-border bg-muted/30 px-5 py-3"><Button type="button" variant={done ? "default" : "ghost"} size="sm" onClick={onClose}>{done ? "Done" : "Cancel"}</Button></div>
  </ProjectDialogFrame>;
}
