import type { IconName } from "./icon.types";

export type TabRoute = "(chats)" | "(directory)" | "(inbox)" | "(dashboard)" | "(nora)";

/** A destination in the bottom tab bar, with its glyph: plain, and filled while selected. */
export interface AppTab {
  route: TabRoute;
  label: string;
  /** `nora` is her own face rather than a glyph. */
  icon: { default: IconName; selected: IconName } | "nora";
}

export interface CurrentRuntimeApi {
  /** The computer the tabs show. Null while it isn't known, or when none is linked. */
  runtimeId: string | null;
  select(runtimeId: string): void;
}

export interface TabBarProps {
  routes: readonly { key: string; name: string }[];
  selectedKey: string | undefined;
  onSelect: (key: string) => void;
}
