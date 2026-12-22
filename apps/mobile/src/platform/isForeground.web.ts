/** Web: whether the user can see the tab right now. */
export const isForeground = (): boolean => typeof document === "undefined" || document.visibilityState === "visible";
