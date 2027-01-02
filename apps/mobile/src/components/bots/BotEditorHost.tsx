import type { BotBinding, BotDefinition } from "@shared/types/bots/bots.types";
import type { SaveRemoteBot } from "@shared/types/remote-access/management.types";
import type { BotEditorHostProps, BotEditorIntent, BotSettingsData } from "@/types/botSettings.types";
import { capabilityGate } from "@shared/remote-access/client/runtimeCompatibility";
import { editBotDraft, findEditableBot, newBotDraft, sameBotBinding, saveBotWithModel } from "@/state/botSettings";
import { notifyBotsChanged } from "@/state/botSettingsChanges";
import { createId } from "@/platform/randomId";
import { randomBotAvatarSeed } from "@shared/bots/avatar/resolve";
import { useBotSettings } from "@/hooks/useBotSettings";
import { useState } from "react";
import { Banner } from "@/components/common/Banner";
import { Button } from "@/components/common/Button";
import { Inset } from "@/components/common/Inset";
import { StateView } from "@/components/common/StateView";
import { BotEditor } from "./BotEditor";

function draftFor(intent: BotEditorIntent, { bots, projects }: BotSettingsData, created: { id: string; seed: number }): { draft: SaveRemoteBot; existing: BotDefinition | null } | { problem: string } {
  if (intent.kind === "create") {
    if (intent.workspaceId && !projects.some(({ id }) => id === intent.workspaceId)) return { problem: "This workspace is no longer available. Create the bot from the bot list instead." };
    return { draft: newBotDraft(created.id, created.seed, intent.workspaceId), existing: null };
  }
  const existing = findEditableBot(bots, intent.botId, intent.scope);
  return existing ? { draft: editBotDraft(existing), existing } : { problem: "This bot is no longer available on this computer." };
}

/** Loads the bot's full settings and opens the editor on them. */
export function BotEditorHost({ session, info, intent, onSaved, onClose }: BotEditorHostProps) {
  const { state, refresh } = useBotSettings(session);
  const [created] = useState(() => ({ id: createId(), seed: randomBotAvatarSeed() }));
  const data = state.status === "ready" ? state.value : state.status === "error" ? state.stale : null;
  if (!data) return state.status === "error" ? <StateView kind="error" title="Couldn’t open the bot" message={state.message} onRetry={refresh} /> : <StateView kind="loading" message="Opening…" />;
  const target = draftFor(intent, data, created);
  if ("problem" in target) return <Inset><Banner tone="attention" title="Couldn’t open the bot" message={target.problem} action={<Button label="OK" compact onPress={onClose} />} /></Inset>;
  const { draft, existing } = target;
  const save = async (input: SaveRemoteBot, binding: BotBinding | null): Promise<void> => {
    if (binding && !sameBotBinding(binding, existing?.binding ?? null)) await session.client.botDefinitions(saveBotWithModel(input, existing, binding));
    else await session.client.saveBot(input);
    notifyBotsChanged(session.runtimeId);
    onSaved(input);
  };
  return <BotEditor session={session} info={info} initial={draft} binding={existing?.binding ?? null} modelLock={capabilityGate(info, "bots.definitions").reason} projects={data.projects} onSave={save} onClose={onClose} />;
}
