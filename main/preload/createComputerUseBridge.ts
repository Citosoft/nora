import {
  computerUseBrowserActivityChannel,
  computerUseBrowserPauseChangedChannel,
  computerUseCloseBrowserTabChannel,
  computerUseGatewayChannel,
  computerUseGatewayReplySchema,
  computerUseOpenBrowserTabChannel,
  computerUsePromptsChangedChannel,
  computerUseStatusChangedChannel
} from "@shared/computer-use/contracts";
import type {
  BrowserAutomationActivityEvent,
  BrowserPausePrompt,
  CloseBrowserTabEvent,
  ComputerUseBridge,
  ComputerUseGatewayReply,
  ComputerUseGatewayRequest,
  OpenBrowserTabEvent
} from "@shared/ipc/types/computerUseGateway.types";
import type { ComputerUseAuthPrompt, ComputerUseStatus } from "@shared/types/computer-use/computerUse.types";
import { invokeIpc } from "./invokeIpc";
import { subscribeToIpcEvent } from "./subscribeToIpcEvent";

async function send(input: ComputerUseGatewayRequest): Promise<ComputerUseGatewayReply> {
  const reply = computerUseGatewayReplySchema.safeParse(await invokeIpc(computerUseGatewayChannel, input));
  return reply.success ? reply.data : { ok: false, message: "Unexpected reply from Nora Computer Use." };
}

export function createComputerUseBridge(): ComputerUseBridge {
  return {
    getStatus: () => send({ kind: "status" }),
    installDriver: () => send({ kind: "install-driver" }),
    answerPrompt: (answer) => send(answer),
    revokeWindow: (windowId) => send({ kind: "revoke-window", windowId }),
    revokeAllWindows: () => send({ kind: "revoke-all" }),
    openPermissionSettings: (permission) => send({ kind: "open-permission-settings", permission }),
    resumeBrowserPause: (promptId, userInput) => send({
      kind: "resume-browser-pause",
      promptId,
      ...(userInput !== undefined ? { userInput } : {})
    }),
    cancelBrowserPause: (promptId) => send({ kind: "cancel-browser-pause", promptId }),
    onPromptsChanged: (listener) => subscribeToIpcEvent<ComputerUseAuthPrompt[]>(computerUsePromptsChangedChannel, listener),
    onStatusChanged: (listener) => subscribeToIpcEvent<ComputerUseStatus>(computerUseStatusChangedChannel, listener),
    onOpenBrowserTab: (listener) => subscribeToIpcEvent<OpenBrowserTabEvent>(computerUseOpenBrowserTabChannel, listener),
    onCloseBrowserTab: (listener) => subscribeToIpcEvent<CloseBrowserTabEvent>(computerUseCloseBrowserTabChannel, listener),
    onBrowserActivity: (listener) => subscribeToIpcEvent<BrowserAutomationActivityEvent>(computerUseBrowserActivityChannel, listener),
    onBrowserPauseChanged: (listener) => subscribeToIpcEvent<BrowserPausePrompt[]>(computerUseBrowserPauseChangedChannel, listener)
  };
}
