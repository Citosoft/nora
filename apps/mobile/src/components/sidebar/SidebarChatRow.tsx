import { View } from "react-native";
import type { SidebarChatRowProps } from "@/types/sidebar.types";
import { providerPresentations } from "@/config/providerIcons";
import { deriveExecutionState } from "@/state/executionState";
import { ProviderIcon } from "@/components/common/ProviderIcon";
import { StatusDot } from "@/components/common/StatusDot";
import { SidebarRow } from "./SidebarRow";

export function SidebarChatRow({ summary, selected, onOpen, onLongPress }: SidebarChatRowProps) {
  const { id, title, provider } = summary.conversation;
  const status = deriveExecutionState(summary);
  const flagged = status.tone === "active" || status.tone === "attention" || status.tone === "danger";
  return (
    <SidebarRow label={title} selected={selected} leading={<ProviderIcon kind={provider.kind} />}
      accessibilityLabel={`${title}, ${providerPresentations[provider.kind].label}, ${status.label}`}
      onPress={() => onOpen(id)} onLongPress={onLongPress ? () => onLongPress(summary) : undefined}
      trailing={flagged ? <View style={{ width: 28, alignItems: "center" }}><StatusDot tone={status.tone} /></View> : null} />
  );
}
