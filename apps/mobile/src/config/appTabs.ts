import type { AppTab } from "@/types/tabs.types";

/** The bottom tab bar, left to right. iPhones show at most five before folding the rest into "More", so Settings opens from the Dashboard and the computer menu. */
export const appTabs: readonly AppTab[] = [
  { route: "(chats)", label: "Threads", icon: { default: "chatbubbles-outline", selected: "chatbubbles" } },
  { route: "(directory)", label: "Bots", icon: { default: "people-outline", selected: "people" } },
  { route: "(nora)", label: "Nora", icon: "nora" },
  { route: "(inbox)", label: "Inbox", icon: { default: "file-tray-outline", selected: "file-tray" } },
  { route: "(dashboard)", label: "Dashboard", icon: { default: "grid-outline", selected: "grid" } }
];
