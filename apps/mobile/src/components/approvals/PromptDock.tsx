import type { ReactNode } from "react";
import { ScrollView, View, useWindowDimensions } from "react-native";
import { layout, spacing } from "@/theme/tokens";

/** Room above the message field for one card waiting on the user; a long one scrolls. */
export function PromptDock({ children }: { children: ReactNode }) {
  const { height } = useWindowDimensions();
  return (
    <View style={{ flexShrink: 1, maxHeight: height * 0.7, width: "100%", maxWidth: layout.chatColumnWidth, alignSelf: "center" }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: spacing.md, paddingVertical: spacing.sm }}>{children}</ScrollView>
    </View>
  );
}
