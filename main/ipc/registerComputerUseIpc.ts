import { desktopCapturer, shell, systemPreferences } from "electron";
import {
  computerUseGatewayChannel,
  computerUseGatewayReplySchema,
  computerUseGatewayRequestSchema
} from "@shared/computer-use/contracts";
import type { ComputerUseIpcDeps } from "@main/types/computer-use/ipc.types";

const MAC_PERMISSION_URLS = {
  accessibility: "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility",
  "screen-recording": "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture"
} as const;

/**
 * Handles Computer Use status queries, per-window authorization prompt answers, OS permission deep-links, and grant revocations.
 */
export function registerComputerUseIpc(deps: ComputerUseIpcDeps): () => void {
  deps.ipc.handle(computerUseGatewayChannel, async (event, input) => {
    if (!deps.isAllowedSender(event)) {
      return { ok: false, message: "This window cannot manage Computer Use requests." };
    }
    const parsed = computerUseGatewayRequestSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, message: "This Computer Use request is not valid." };
    }
    try {
      const request = parsed.data;
      let status;
      if (request.kind === "status" || request.kind === "pending") {
        status = await deps.service.getStatus();
      } else if (request.kind === "install-driver") {
        status = await deps.service.installDriver();
      } else if (request.kind === "revoke-window") {
        status = await deps.service.revokeWindow(request.windowId);
      } else if (request.kind === "revoke-all") {
        status = await deps.service.revokeAllWindows();
      } else if (request.kind === "resume-browser-pause") {
        deps.browser?.resolvePause(request.promptId, "resumed", request.userInput);
        status = await deps.service.getStatus();
      } else if (request.kind === "cancel-browser-pause") {
        deps.browser?.resolvePause(request.promptId, "cancelled");
        status = await deps.service.getStatus();
      } else if (request.kind === "open-permission-settings") {
        if (process.platform === "darwin") {
          if (request.permission === "accessibility") {
            // Triggers the native macOS prompt and registers Nora in the Accessibility list.
            systemPreferences.isTrustedAccessibilityClient(true);
          } else {
            // Triggers a minimal screen capture probe so macOS registers Nora in the Screen Recording list.
            await desktopCapturer.getSources({ types: ["screen"], thumbnailSize: { width: 1, height: 1 } }).catch(() => undefined);
          }
          await shell.openExternal(MAC_PERMISSION_URLS[request.permission]);
        }
        status = await deps.service.getStatus();
      } else {
        status = await deps.service.answerPrompt(request);
      }
      return computerUseGatewayReplySchema.parse({ ok: true, status });
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error && error.message ? error.message : "The Computer Use request could not be completed."
      };
    }
  });
  return () => {
    deps.ipc.removeHandler(computerUseGatewayChannel);
  };
}
