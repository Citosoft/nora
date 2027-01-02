import { useState } from "react";
import { router } from "expo-router";
import type { BotRoutinesProps } from "@/types/botProfile.types";
import { layout } from "@/theme/tokens";
import { draftKeys } from "@/drafts/draftStore";
import { botChatHref } from "@/state/botChats";
import { NEW_ROUTINE_DRAFT, presentRoutine } from "@/state/botProfile";
import { capabilityGate } from "@shared/remote-access/client/runtimeCompatibility";
import { useBotRoutines } from "@/hooks/useBotRoutines";
import { useDraft } from "@/hooks/useDraft";
import { useNow } from "@/hooks/useNow";
import { ListRow } from "@/components/common/ListRow";
import { ListSection } from "@/components/common/ListSection";
import { RoutineEditor } from "./RoutineEditor";
import { RoutineSheet } from "./RoutineSheet";

/** What a bot does by itself and when. Computers that cannot take a new routine from here have it set up in the bot's chat. */
export function BotRoutines({ runtimeId, bot, session, info }: BotRoutinesProps) {
  const gate = capabilityGate(info, "bots.routines");
  const { value, loadError, saveError, saving, save, refresh } = useBotRoutines(gate.enabled ? session : null, bot.id);
  const [openId, setOpenId] = useState<string | null>(null);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [creating, setCreating] = useState(false);
  const canCreate = capabilityGate(info, "routines.manage").enabled;
  const now = useNow();
  const [draft, setDraft] = useDraft(bot.chatConversationId ? draftKeys.chat(runtimeId, bot.chatConversationId)
    : draftKeys.bot(runtimeId, bot.id, bot.scope.kind === "workspace" ? bot.scope.workspaceId : null));

  if (!gate.enabled) return info ? <ListSection header="Routines" footer={gate.reason}>{null}</ListSection> : null;

  const ask = (): void => {
    setCreating(false);
    if (!draft.trim()) setDraft(NEW_ROUTINE_DRAFT);
    router.dismissTo(botChatHref(runtimeId, bot));
  };
  return (
    <>
      <ListSection header="Routines" separatorInset={layout.rowIconInset} footer={value?.length === 0 ? `Work ${bot.name} does by itself, such as a summary every morning.` : undefined}>
        {!value ? loadError ? <ListRow title="Couldn’t load routines" subtitle={`${loadError} Tap to try again.`} subtitleLines={0} icon="refresh" onPress={refresh} />
          : <ListRow title="Loading…" icon="time-outline" /> : null}
        {value?.map((routine) => {
          const { icon, status } = presentRoutine(routine, now);
          return <ListRow key={routine.id} title={routine.name} subtitle={routine.when} icon={icon} value={status} accessory="chevron"
            onPress={() => { setOpenId(routine.id); setSheetVisible(true); }} />;
        })}
        {value ? <ListRow title="Add a routine" icon="add" accessibilityHint={canCreate ? undefined : `Opens your chat with ${bot.name}`} onPress={canCreate ? () => setCreating(true) : ask} /> : null}
      </ListSection>
      <RoutineSheet routine={value?.find(({ id }) => id === openId) ?? null} visible={sheetVisible} saving={saving} error={saveError}
        onAction={(action) => { if (openId) save({ routineId: openId, action }); }} onClose={() => setSheetVisible(false)} />
      {creating ? <RoutineEditor bot={bot} session={session} onAsk={ask} onClose={() => setCreating(false)} onSaved={() => { setCreating(false); refresh(); }} /> : null}
    </>
  );
}
