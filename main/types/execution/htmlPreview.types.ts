import type { McpAppFrameServer } from "./mcpApp.types";
import type { SlashCommandsIpcDeps } from "./slashCommands.types";

export interface HtmlPreviewIpcDeps extends Pick<SlashCommandsIpcDeps, "ipc" | "isAllowedSender"> {
  frames: Pick<McpAppFrameServer, "register">;
}
