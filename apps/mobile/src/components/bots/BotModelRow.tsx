import { useState } from "react";
import type { BotBinding } from "@shared/types/bots/bots.types";
import type { BotModelRowProps } from "@/types/botSettings.types";
import { botBindingFrom, pickerBinding, sameBotBinding } from "@/state/botSettings";
import { providerSelection } from "@/state/providerPicker";
import { useProviderOptions } from "@/hooks/useProviderOptions";
import { ModelSheet } from "@/components/chat/ModelSheet";
import { ListRow } from "@/components/common/ListRow";

/** The model a bot works with. Tapping it offers the computer's models, reasoning and permissions. */
export function BotModelRow({ session, workspaceId, binding, busy = false, onChange }: BotModelRowProps) {
  const { providers, defaultBinding, problem, refresh } = useProviderOptions(session, workspaceId);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<BotBinding | null>(null);
  const current = draft ?? binding;
  const value = current ? pickerBinding(current) : defaultBinding;
  const { model } = providerSelection(providers, value);
  const name = model?.name ?? value?.model;
  const close = (): void => {
    setOpen(false);
    setDraft(null);
    if (draft && !sameBotBinding(draft, binding)) onChange(draft);
  };
  return <>
    <ListRow title="Model" value={busy ? "Saving…" : !name ? "Default" : current ? name : `${name} (default)`} icon="hardware-chip-outline" accessory="chevron" disabled={busy}
      accessibilityHint="Choose the model, reasoning and permissions" onPress={() => setOpen(true)} />
    <ModelSheet visible={open} providers={providers} value={value} problem={problem} onRefresh={refresh} onClose={close}
      onChange={(next) => setDraft(botBindingFrom(current, next))} />
  </>;
}
