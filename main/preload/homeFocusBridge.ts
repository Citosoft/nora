import { homeFocusChannel, homeFocusCommandChannel, homeFocusSchema } from "@shared/focus/home";
import type { HomeFocusBridge } from "@shared/types/focus/home.types";
import { invokeIpc } from "./invokeIpc";

export const homeFocusBridge: HomeFocusBridge = {
  async read(items) { return homeFocusSchema.parse(await invokeIpc(homeFocusChannel, items)); },
  async command(cmd) { await invokeIpc(homeFocusCommandChannel, cmd); }
};
