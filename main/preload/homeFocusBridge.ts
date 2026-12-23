import { homeFocusChannel, homeFocusCommandChannel, homeFocusSchema } from "@shared/focus/home";
import type { HomeFocusBridge } from "@shared/types/focus/home.types";
import { invokeIpc } from "./invokeIpc";

export const homeFocusBridge: HomeFocusBridge = {
  async read(request) { return homeFocusSchema.parse(await invokeIpc(homeFocusChannel, request)); },
  async command(cmd) { await invokeIpc(homeFocusCommandChannel, cmd); }
};
