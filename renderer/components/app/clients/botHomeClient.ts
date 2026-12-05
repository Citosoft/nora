import type { BotHomeBridge } from "@shared/ipc/types/botHomeGateway.types";

export const botHomeClient: BotHomeBridge = {
  request: (input) => window.nora.botHome.request(input),
  onChanged: (listener) => window.nora.botHome.onChanged(listener)
};
