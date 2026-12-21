import { useEffect, useState } from "react";
import { NORA_CHAT } from "@shared/bots/noraChat";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { ThreadModelDefaultFields } from "@/components/app/panels/settings/ThreadModelDefaultSetting";
import { SpeakerAvatar } from "@/components/app/shared/SpeakerAvatar";
import type { AssistantSetupProps } from "@/components/app/types/modelPicker.types";

export function AssistantSetup({ onSavingChange, refreshProviders = false }: AssistantSetupProps) {
  const { boot, request } = useNativeRuntimePorts();
  const [refresh, setRefresh] = useState<"loading" | "ready" | "failed">(refreshProviders ? "loading" : "ready");
  const workspace = boot.workspaces.find((entry) => entry.kind === "personal") ?? boot.workspaces[0];

  // Developer setup can install tools outside the native account flow.
  useEffect(() => {
    if (!refreshProviders) return;
    let active = true;
    void request({ kind: "refresh-providers" }).then(
      () => { if (active) setRefresh("ready"); },
      () => { if (active) setRefresh("failed"); }
    );
    return () => { active = false; };
  }, [refreshProviders, request]);

  return <section aria-label="Nora’s chat model" className="mx-auto w-full max-w-md space-y-6 py-4">
    <div className="flex items-start gap-3">
      <SpeakerAvatar botId={NORA_CHAT.id} avatar={NORA_CHAT.avatar} size={44} className="role-enter-logo" />
      <div className="space-y-2 text-sm leading-relaxed">
        <p className="role-enter-copy w-fit rounded-2xl rounded-tl-sm bg-muted px-4 py-2.5">Hi, I’m Nora, your built-in assistant.</p>
        <p className="role-enter-copy rounded-2xl rounded-tl-sm bg-muted px-4 py-2.5" style={{ animationDelay: "300ms" }}>
          Message me from Bots to turn notes into tasks, plan your day or get help using Nora.
        </p>
      </div>
    </div>
    <div className="role-enter-actions space-y-3">
      <h2 className="text-xl font-semibold">Which model should I use?</h2>
      <p className="text-sm leading-relaxed text-muted-foreground">
        A smaller model can cost less for everyday requests. This choice won’t change the model for your other chats.
      </p>
      {refresh === "loading" ? <p role="status" className="text-sm">Checking available providers…</p> : <>
        {refresh === "failed" && <p role="alert" className="text-sm text-destructive">Couldn’t refresh providers. Newly installed tools may be missing.</p>}
        {workspace && <ThreadModelDefaultFields target="nora-chat" workspace={workspace.workspace} suggestProvider onSavingChange={onSavingChange} />}
      </>}
      <p className="text-xs leading-relaxed text-muted-foreground">
        {!boot.personalization.noraChatModel && "If you skip, Nora uses your new chat default or the first available model. "}
        You can change this later in Settings → Bots.
      </p>
    </div>
  </section>;
}
