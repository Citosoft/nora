import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { KeyboardAvoidingArea } from "@/components/common/KeyboardAvoidingArea";

interface DockedAreaProps {
  /** The scrolling content. Pad its end by the dock's height, so the last of it can be scrolled clear. */
  children: ReactNode;
  /** Floats over the bottom of the content, which shows through its glass. */
  dock: ReactNode;
  onDockHeight: (height: number) => void;
}

/** A chat's messages with the message field floating over them, both kept above the on-screen keyboard. */
export function DockedArea({ children, dock, onDockHeight }: DockedAreaProps) {
  return (
    <KeyboardAvoidingArea gap={0}>
      <View style={styles.area}>
        {children}
        <View pointerEvents="box-none" style={styles.dock} onLayout={(event) => onDockHeight(event.nativeEvent.layout.height)}>{dock}</View>
      </View>
    </KeyboardAvoidingArea>
  );
}

const styles = StyleSheet.create({
  area: { flex: 1, minHeight: 0 },
  dock: { position: "absolute", left: 0, right: 0, bottom: 0, maxHeight: "100%" }
});
