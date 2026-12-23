import type { HomeFocusBridge } from "@shared/types/focus/home.types";

export const homeFocusClient: HomeFocusBridge = {
  read: async (request) => window.nora.homeFocus.read(request),
  command: async (cmd) => window.nora.homeFocus.command(cmd)
};
