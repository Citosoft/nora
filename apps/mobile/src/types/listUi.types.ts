import type { ReactElement, ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import type { IconName, MenuIcon } from "./icon.types";

export type RowAccessory = "chevron" | "checkmark" | "none";

/** A Settings-style rounded square with a white glyph on a solid colour. */
export interface IconTileSpec {
  icon: IconName;
  color: string;
}

export interface ListRowProps {
  title: string;
  subtitle?: string | null | undefined;
  /** Right-aligned secondary text (iOS "value" cell). */
  value?: string | null | undefined;
  /** A plain outline glyph before the title. */
  icon?: IconName;
  /** Custom leading content (e.g. a bot avatar or status dot) when a glyph does not fit. */
  leading?: ReactNode;
  /** Custom trailing content shown before the accessory. */
  trailing?: ReactNode;
  accessory?: RowAccessory;
  /** Draws a switch in this position; `onPress` flips it. */
  switchedOn?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  destructive?: boolean;
  /** Centred tinted label, for action rows such as "Sign out". */
  centered?: boolean;
  disabled?: boolean;
  /** Lines before truncation; 0 lets long explanatory rows wrap fully. */
  titleLines?: number;
  subtitleLines?: number;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

export interface ListSectionProps {
  header?: string | undefined;
  footer?: ReactNode;
  /** Leading inset of the separators between rows; rows with icon tiles align them with the title. */
  separatorInset?: number;
  children: ReactNode;
}

/** A setting whose control sits in the row itself. */
export interface ControlRowProps {
  title: string;
  subtitle?: string;
  icon?: IconName;
  children: ReactNode;
}

export interface SegmentOption<Id extends string> {
  id: Id;
  text: string;
}

export interface SegmentedControlProps<Id extends string> {
  /** Spoken name of the group. */
  label: string;
  options: readonly SegmentOption<Id>[];
  selectedId: Id;
  onSelect: (id: Id) => void;
  disabled?: boolean;
}

export interface SwitchIndicatorProps {
  on: boolean;
  disabled?: boolean;
  onToggle: () => void;
}

export interface ActionSheetOption {
  leading?: ReactNode;
  /** Wait for the iOS sheet to close before presenting another native picker. */
  afterDismiss?: boolean;
  label: string;
  onPress: () => void;
  icon?: MenuIcon;
  destructive?: boolean;
  /** Shows a checkmark (for pickers). */
  selected?: boolean;
}

export interface MenuContent {
  title?: string | undefined;
  message?: string | undefined;
  options: readonly ActionSheetOption[];
}

export interface ActionSheetProps extends MenuContent {
  visible: boolean;
  onClose: () => void;
}

export interface OptionsMenuProps extends MenuContent {
  /** What the button is called aloud; iOS reads this in place of the button's own label. */
  label: string;
  disabled?: boolean;
  /** Layout of the button's place on iOS, where the system wraps it. */
  style?: StyleProp<ViewStyle>;
  /** Draws the button. `open` does nothing on iOS, where the system opens the menu by itself. */
  children: (open: () => void) => ReactElement;
}

export interface NativeMenuProps {
  label: string;
  style?: StyleProp<ViewStyle>;
  /** The button, in React Native views. */
  trigger: ReactElement;
  /** SwiftUI menu items. */
  children: ReactNode;
}
