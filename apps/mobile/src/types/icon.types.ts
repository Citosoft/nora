import type { ComponentProps } from "react";
import type Ionicons from "@expo/vector-icons/Ionicons";
import type { menuSymbols } from "@/config/menuSymbols";

/** Ionicons glyph names; the shared `Icon` component is the only place that renders them. */
export type IconName = ComponentProps<typeof Ionicons>["name"];

/** Icons that menus can use, because each has an SF Symbol for iOS. */
export type MenuIcon = keyof typeof menuSymbols;

export interface IconProps {
  name: IconName;
  size?: number;
  color: string;
}
