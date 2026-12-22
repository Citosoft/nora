import { ScrollView, View, useWindowDimensions } from "react-native";
import type { RequestDockProps } from "@/types/approval.types";
import { layout, spacing } from "@/theme/tokens";
import { RequestCard } from "./RequestCard";

/** Whatever the agent is waiting on, pinned above the message field and asked one at a time. */
export function RequestDock({ request, count, folded, onToggle, ...card }: RequestDockProps) {
  const { height } = useWindowDimensions();
  return (
    <View style={{ flexShrink: 1, maxHeight: height * 0.7, width: "100%", maxWidth: layout.chatColumnWidth, alignSelf: "center" }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: spacing.md, paddingVertical: spacing.sm }}>
        <RequestCard key={request.id} {...card} request={request} fold={{ folded, onToggle, docked: true }} position={count > 1 ? `1 of ${count}` : null} />
      </ScrollView>
    </View>
  );
}
