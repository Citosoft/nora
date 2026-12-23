import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { spacing } from "@/theme/tokens";
import { Button } from "@/components/common/Button";
import { TopStripFrame } from "@/components/common/TopStripFrame";
import { useDemoMode } from "@/hooks/useDemoMode";
import { DemoConnectionPicker } from "./DemoConnectionPicker";

/** In demo mode, a slim strip above every screen lets the user break the simulated connection and offers a way out. */
export function DemoFrame({ children }: { children: ReactNode }) {
  const { active, connection, exit } = useDemoMode();
  if (!active) return <>{children}</>;
  return (
    <TopStripFrame strip={(
      <View style={styles.row}>
        <DemoConnectionPicker connection={connection} />
        <Button label="Leave demo" compact variant="ghost" onPress={exit} />
      </View>
    )}>{children}</TopStripFrame>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm }
});
