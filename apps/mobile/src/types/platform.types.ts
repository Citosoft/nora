import type { ComponentRef } from "react";
import type { TextInput, TextInputKeyPressEvent, TextStyle } from "react-native";

export type TextInputHandle = ComponentRef<typeof TextInput>;

/** Where the web app is running, for home-screen install guidance. */
export type InstallContext =
  | { kind: "native" }
  | { kind: "installed" }
  | { kind: "ios-safari" }
  | { kind: "ios-other-browser" }
  | { kind: "android" }
  | { kind: "desktop" };

export type ForegroundListener = () => void;
export type SubscribeToForeground = (listener: ForegroundListener) => () => void;

export interface HapticFeedback {
  /** Picking an option or copying something. */
  select(): void;
  send(): void;
  success(): void;
  warning(): void;
}
export type ShareText = (text: string) => Promise<void>;

/** Where the message field differs between a browser textarea and a native text view. */
export interface ComposerInputPlatform {
  style: TextStyle;
  /** Resizes the field to its content; a no-op where the platform already does. */
  fitHeight(input: TextInputHandle | null): void;
  sendsOnEnter(event: TextInputKeyPressEvent): boolean;
}
