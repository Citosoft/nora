export interface WindowStateTarget {
  isDestroyed: () => boolean;
  isMaximized: () => boolean;
  isFullScreen: () => boolean;
}

export interface WindowStateEventTarget {
  on(
    event: "maximize" | "unmaximize" | "enter-full-screen" | "leave-full-screen" | "restore",
    listener: () => void
  ): unknown;
}
