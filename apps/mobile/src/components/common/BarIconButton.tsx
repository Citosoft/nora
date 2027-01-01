import type { ReactNode } from "react";
import { Pressable, StyleSheet } from "react-native";
import { layout } from "@/theme/tokens";
import { GlassButton } from "./GlassButton";

interface BarIconButtonProps {
  label: string;
  onPress: () => void;
  children: ReactNode;
  disabled?: boolean;
  /** Just the glyph, for a control inside a row or strip of content rather than in a bar. */
  plain?: boolean;
}

/** A glyph with a full touch target: round glass in a bar or sheet header, bare inside content. */
export function BarIconButton({ label, onPress, children, disabled = false, plain = false }: BarIconButtonProps) {
  if (!plain) return <GlassButton label={label} onPress={onPress} disabled={disabled} style={styles.target}>{children}</GlassButton>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} hitSlop={6}
      style={({ pressed }) => [styles.target, styles.plain, { opacity: disabled ? 0.35 : pressed ? 0.5 : 1 }]}>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: { width: layout.minTouchTarget, height: layout.minTouchTarget },
  plain: { alignItems: "center", justifyContent: "center" }
});
