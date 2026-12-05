import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { NORA_TOOLS } from "@shared/nora-tools/catalog";
import type { NoraToolContext, NoraToolDeps } from "@main/types/nora-tools/noraTools.types";
import { formatDesktopWindowList } from "../operations/computerUse";
import { runTool, runToolResult } from "./result";

const windowIdSchema = z.string().trim().min(1).max(200).describe("window_id from desktop_list_windows");

export function registerComputerUseTools(
  server: McpServer,
  context: NoraToolContext,
  deps: NoraToolDeps,
  requestSignal: AbortSignal
): void {
  server.registerTool("desktop_list_windows", {
    ...NORA_TOOLS.desktop_list_windows,
    annotations: { readOnlyHint: true, openWorldHint: false }
  }, () => runTool(async () => formatDesktopWindowList(await deps.computerUse.listWindows(context))));

  server.registerTool("desktop_window_state", {
    ...NORA_TOOLS.desktop_window_state,
    inputSchema: {
      window_id: windowIdSchema,
      include_screenshot: z.boolean().optional().describe("Include a PNG screenshot of the window (default false)"),
      query: z.string().trim().min(1).max(200).optional().describe("Optional filter query to focus the accessibility tree")
    },
    annotations: { readOnlyHint: true, openWorldHint: false }
  }, (input) => runToolResult(async () => {
    const state = await deps.computerUse.getWindowState(input.window_id, {
      ...(input.include_screenshot !== undefined ? { includeScreenshot: input.include_screenshot } : {}),
      ...(input.query ? { query: input.query } : {})
    }, context, requestSignal);
    const header = `Window ${state.window.id} (${state.window.appName}${state.window.title ? `: ${state.window.title}` : ""})\n\n${state.tree}`;
    return {
      content: [
        { type: "text", text: header },
        ...(state.screenshotBase64
          ? [{ type: "image" as const, data: state.screenshotBase64, mimeType: state.screenshotMimeType ?? "image/png" }]
          : [])
      ]
    };
  }));

  server.registerTool("desktop_click", {
    ...NORA_TOOLS.desktop_click,
    inputSchema: {
      window_id: windowIdSchema,
      element_token: z.string().trim().min(1).max(200).optional().describe("Element token from desktop_window_state"),
      x: z.number().optional().describe("Window-relative x coordinate"),
      y: z.number().optional().describe("Window-relative y coordinate"),
      button: z.enum(["left", "right", "middle"]).optional().describe("Mouse button (default left)"),
      double_click: z.boolean().optional().describe("Double-click instead of single-click")
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true }
  }, (input) => runTool(() => deps.computerUse.click({
    windowId: input.window_id,
    ...(input.element_token ? { elementToken: input.element_token } : {}),
    ...(input.x !== undefined ? { x: input.x } : {}),
    ...(input.y !== undefined ? { y: input.y } : {}),
    ...(input.button ? { button: input.button } : {}),
    ...(input.double_click !== undefined ? { doubleClick: input.double_click } : {})
  }, context, requestSignal)));

  server.registerTool("desktop_type", {
    ...NORA_TOOLS.desktop_type,
    inputSchema: {
      window_id: windowIdSchema,
      text: z.string().min(1).max(50_000).describe("Text to type into the authorized window"),
      element_token: z.string().trim().min(1).max(200).optional().describe("Optional target element token from desktop_window_state"),
      submit: z.boolean().optional().describe("Press Enter after typing")
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true }
  }, (input) => runTool(() => deps.computerUse.typeText({
    windowId: input.window_id,
    text: input.text,
    ...(input.element_token ? { elementToken: input.element_token } : {}),
    ...(input.submit !== undefined ? { submit: input.submit } : {})
  }, context, requestSignal)));

  server.registerTool("desktop_press_key", {
    ...NORA_TOOLS.desktop_press_key,
    inputSchema: {
      window_id: windowIdSchema,
      key: z.string().min(1).max(40).describe("Key name (e.g. Enter, Tab, Escape, a)"),
      modifiers: z.array(z.enum(["Alt", "Control", "Meta", "Shift"])).optional().describe("Optional modifier keys")
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true }
  }, (input) => runTool(() => deps.computerUse.pressKey({
    windowId: input.window_id,
    key: input.key,
    ...(input.modifiers ? { modifiers: input.modifiers } : {})
  }, context, requestSignal)));

  server.registerTool("desktop_scroll", {
    ...NORA_TOOLS.desktop_scroll,
    inputSchema: {
      window_id: windowIdSchema,
      delta_x: z.number().optional().describe("Horizontal scroll delta"),
      delta_y: z.number().describe("Vertical scroll delta (positive scrolls down, negative scrolls up)"),
      element_token: z.string().trim().min(1).max(200).optional().describe("Optional target element token"),
      x: z.number().optional().describe("Optional window-relative x coordinate"),
      y: z.number().optional().describe("Optional window-relative y coordinate")
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true }
  }, (input) => runTool(() => deps.computerUse.scroll({
    windowId: input.window_id,
    ...(input.delta_x !== undefined ? { deltaX: input.delta_x } : {}),
    deltaY: input.delta_y,
    ...(input.element_token ? { elementToken: input.element_token } : {}),
    ...(input.x !== undefined ? { x: input.x } : {}),
    ...(input.y !== undefined ? { y: input.y } : {})
  }, context, requestSignal)));
}
