import { View } from "react-native";
import type { IconTileSpec } from "@/types/listUi.types";
import { layout, radii } from "@/theme/tokens";
import { useTheme } from "@/hooks/useTheme";
import { Icon } from "./Icon";

/** Settings-style rounded square with a white glyph, leading a list row. The accent is itself white in the dark theme, so its glyph is dark there. */
export function IconTile({ icon, color, size = layout.iconTile }: IconTileSpec & { size?: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: radii.xs + 1, backgroundColor: color, alignItems: "center", justifyContent: "center" }}>
      <Icon name={icon} size={Math.round(size * 0.6)} color={color === colors.accent ? colors.accentText : "#FFFFFF"} />
    </View>
  );
}
