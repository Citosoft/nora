import { useState } from "react";
import type { SignInCodeFormProps } from "@/components/app/types/remoteAgents.types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Takes the code a sign-in page ends with. */
export function SignInCodeForm({ agentLabel, error, onSubmit }: SignInCodeFormProps) {
  const [code, setCode] = useState("");
  const [sending, setSending] = useState(false);
  return <form className="space-y-2" onSubmit={(event) => {
    event.preventDefault();
    setSending(true);
    void onSubmit(code.trim()).finally(() => setSending(false));
  }}>
    <label className="block space-y-1.5 text-xs font-medium"><span>Then paste the code {agentLabel} shows you</span>
      <span className="flex gap-2"><Input value={code} onChange={(event) => setCode(event.target.value)} autoComplete="off" spellCheck={false} className="h-9 min-w-0 flex-1 font-mono text-xs font-normal" />
        <Button type="submit" className="h-9" disabled={sending || !code.trim()}>Finish</Button></span></label>
    {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
  </form>;
}
