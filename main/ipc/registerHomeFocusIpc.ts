import { createHomeFocus } from "@main/focus/homeFocus";
import type { HomeFocusIpcDeps } from "@main/types/focus/home.types";
import { homeFocusChannel, homeFocusCommandChannel, homeFocusCommandSchema, homeFocusSchema, homeRequestSchema } from "@shared/focus/home";

export function registerHomeFocusIpc(deps: HomeFocusIpcDeps): () => void {
  const read = createHomeFocus(deps);
  deps.ipc.handle(homeFocusChannel, async (event, input) => {
    if (!deps.isAllowedSender(event)) throw new Error("This window cannot review Home");
    const { items, forge } = homeRequestSchema.parse(input);
    return homeFocusSchema.parse(await read(items, forge));
  });
  deps.ipc.handle(homeFocusCommandChannel, async (event, input) => {
    if (!deps.isAllowedSender(event)) throw new Error("This window cannot update Home triage");
    await deps.triage.command(homeFocusCommandSchema.parse(input));
  });
  return () => {
    deps.ipc.removeHandler(homeFocusChannel);
    deps.ipc.removeHandler(homeFocusCommandChannel);
  };
}
