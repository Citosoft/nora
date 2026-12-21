import type { HomeFocusBridge } from "@shared/types/focus/home.types";

export const homeFocusClient: HomeFocusBridge = {
  read: async (items) => window.nora.homeFocus.read(items),
  command: async (cmd) => window.nora.homeFocus.command(cmd)
};
