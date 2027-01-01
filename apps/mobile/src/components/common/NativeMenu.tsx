import { StyleSheet, View } from "react-native";
import { Host, Menu, Rectangle } from "@expo/ui/swift-ui";
import { accessibilityLabel, contentShape, foregroundStyle, menuOrder, shapes } from "@expo/ui/swift-ui/modifiers";
import type { NativeMenuProps } from "@/types/listUi.types";

/**
 * iOS only (import it from `.ios.tsx` files): Apple's menu, opened by one of our own buttons.
 * The menu is a clear layer over the button rather than its parent, because content hosted by
 * SwiftUI ignores the widths around it: long titles stop truncating and rows stop filling.
 */
export function NativeMenu({ label, style, trigger, children }: NativeMenuProps) {
  return (
    <View style={[styles.fit, style]}>
      {/* VoiceOver must land on the menu: pressing the button under it does nothing. */}
      <View style={styles.fit} accessibilityElementsHidden pointerEvents="none">{trigger}</View>
      <Host style={StyleSheet.absoluteFill} ignoreSafeArea="all">
        <Menu modifiers={[menuOrder("fixed"), accessibilityLabel(label)]}
          label={<Rectangle modifiers={[foregroundStyle("transparent"), contentShape(shapes.rectangle())]} />}>
          {children}
        </Menu>
      </Host>
    </View>
  );
}

const styles = StyleSheet.create({
  fit: { flexShrink: 1, minWidth: 0, maxWidth: "100%" }
});
