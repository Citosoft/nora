import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { NORA_TOOLS } from "@shared/nora-tools/catalog";
import type { NoraToolContext, NoraToolDeps } from "@main/types/nora-tools/noraTools.types";
import { formatBrowserConsole, formatBrowserPageList, formatBrowserSnapshot } from "../operations/browser";
import { runTool, runToolResult } from "./result";

const pageIdSchema = z.string().trim().min(1).max(120).describe("Page id from browser_list_pages or browser_open");

export function registerBrowserTools(
  server: McpServer,
  context: NoraToolContext,
  deps: NoraToolDeps,
  requestSignal: AbortSignal
): void {
  server.registerTool("browser_list_pages", {
    ...NORA_TOOLS.browser_list_pages,
    annotations: { readOnlyHint: true, openWorldHint: false }
  }, () => runTool(() => formatBrowserPageList(deps.browser.listPages(context))));

  server.registerTool("browser_open", {
    ...NORA_TOOLS.browser_open,
    inputSchema: {
      url: z.string().trim().min(1).max(4000).describe("http://, https://, or about:blank URL to open"),
      width: z.number().int().min(320).max(2560).optional().describe("Optional viewport width in pixels (default 1280)"),
      height: z.number().int().min(240).max(1600).optional().describe("Optional viewport height in pixels (default 800)")
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true }
  }, (input) => runTool(async () => {
    const page = await deps.browser.open(input.url, {
      ...(input.width !== undefined ? { width: input.width } : {}),
      ...(input.height !== undefined ? { height: input.height } : {})
    }, context);
    const kindLabel = page.kind === "tab" ? "browser tab" : "offscreen page";
    return `Opened ${kindLabel} ${page.id}: ${page.title} — ${page.url}`;
  }));

  server.registerTool("browser_navigate", {
    ...NORA_TOOLS.browser_navigate,
    inputSchema: {
      page_id: pageIdSchema,
      url: z.string().trim().min(1).max(4000).describe("http://, https://, or about:blank URL to navigate to")
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true }
  }, (input) => runTool(async () => {
    const page = await deps.browser.navigate(input.page_id, input.url, context);
    return `Navigated ${page.id} to ${page.url} (${page.title}).`;
  }));

  server.registerTool("browser_snapshot", {
    ...NORA_TOOLS.browser_snapshot,
    inputSchema: {
      page_id: pageIdSchema,
      max_nodes: z.number().int().min(10).max(1000).optional().describe("Maximum accessibility nodes to include (default 250)"),
      interactive_only: z.boolean().optional().describe("When true, include only interactive controls")
    },
    annotations: { readOnlyHint: true, openWorldHint: false }
  }, (input) => runTool(async () => formatBrowserSnapshot(await deps.browser.snapshot(input.page_id, {
    ...(input.max_nodes !== undefined ? { maxNodes: input.max_nodes } : {}),
    ...(input.interactive_only !== undefined ? { interactiveOnly: input.interactive_only } : {})
  }, context))));

  server.registerTool("browser_click", {
    ...NORA_TOOLS.browser_click,
    inputSchema: {
      page_id: pageIdSchema,
      ref: z.string().trim().min(1).max(40).optional().describe("Interactive element ref from browser_snapshot (e.g. @e3)"),
      selector: z.string().trim().min(1).max(500).optional().describe("CSS selector fallback if not using ref"),
      x: z.number().optional().describe("Viewport x coordinate (requires y)"),
      y: z.number().optional().describe("Viewport y coordinate (requires x)")
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true }
  }, (input) => runTool(async () => {
    const result = await deps.browser.click(input.page_id, {
      ...(input.ref ? { ref: input.ref } : {}),
      ...(input.selector ? { selector: input.selector } : {}),
      ...(input.x !== undefined ? { x: input.x } : {}),
      ...(input.y !== undefined ? { y: input.y } : {})
    }, context);
    return `Clicked ${result.describedTarget} on ${result.page.id} (${result.page.url}).`;
  }));

  server.registerTool("browser_fill", {
    ...NORA_TOOLS.browser_fill,
    inputSchema: {
      page_id: pageIdSchema,
      ref: z.string().trim().min(1).max(40).optional().describe("Interactive element ref from browser_snapshot (e.g. @e5)"),
      selector: z.string().trim().min(1).max(500).optional().describe("CSS selector fallback if not using ref"),
      value: z.string().max(100_000).describe("Text to enter into the field"),
      submit: z.boolean().optional().describe("Press Enter after typing (default false)")
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true }
  }, (input) => runTool(async () => {
    const result = await deps.browser.fill(input.page_id, {
      ...(input.ref ? { ref: input.ref } : {}),
      ...(input.selector ? { selector: input.selector } : {})
    }, input.value, input.submit === true, context);
    return `Filled ${result.describedTarget} on ${result.page.id}${input.submit ? " and pressed Enter" : ""}.`;
  }));

  server.registerTool("browser_press", {
    ...NORA_TOOLS.browser_press,
    inputSchema: {
      page_id: pageIdSchema,
      key: z.string().min(1).max(40).describe("Key name (e.g. Enter, Tab, Escape, ArrowDown, a)"),
      modifiers: z.array(z.enum(["Alt", "Control", "Meta", "Shift"])).optional().describe("Optional modifier keys")
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true }
  }, (input) => runTool(async () => {
    const result = await deps.browser.press(input.page_id, input.key, input.modifiers, context);
    return `Pressed ${result.key} on ${result.page.id}.`;
  }));

  server.registerTool("browser_evaluate", {
    ...NORA_TOOLS.browser_evaluate,
    inputSchema: {
      page_id: pageIdSchema,
      expression: z.string().min(1).max(40_000).describe("JavaScript expression to evaluate in the page")
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true }
  }, (input) => runTool(async () => {
    const result = await deps.browser.evaluate(input.page_id, input.expression, context);
    return result.output;
  }));

  server.registerTool("browser_screenshot", {
    ...NORA_TOOLS.browser_screenshot,
    inputSchema: {
      page_id: pageIdSchema,
      full_page: z.boolean().optional().describe("Capture beyond the viewport (default false)")
    },
    annotations: { readOnlyHint: true, openWorldHint: false }
  }, (input) => runToolResult(async () => {
    const shot = await deps.browser.screenshot(input.page_id, input.full_page === true, context);
    return {
      content: [
        { type: "text", text: `Screenshot of ${shot.page.id} (${shot.page.title} — ${shot.page.url}, ${shot.width}x${shot.height}).` },
        { type: "image", data: shot.dataBase64, mimeType: shot.mimeType }
      ]
    };
  }));

  server.registerTool("browser_console", {
    ...NORA_TOOLS.browser_console,
    inputSchema: {
      page_id: pageIdSchema,
      limit: z.number().int().min(1).max(100).optional().describe("Maximum recent console entries (default 50)")
    },
    annotations: { readOnlyHint: true, openWorldHint: false }
  }, (input) => runTool(() => formatBrowserConsole(deps.browser.consoleLogs(input.page_id, input.limit, context))));

  server.registerTool("browser_close", {
    ...NORA_TOOLS.browser_close,
    inputSchema: {
      page_id: pageIdSchema
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
  }, (input) => runTool(async () => {
    const closed = await deps.browser.close(input.page_id, context);
    return closed ? `Closed browser page ${input.page_id}.` : `Page ${input.page_id} was already closed.`;
  }));

  server.registerTool("browser_pause_for_user", {
    ...NORA_TOOLS.browser_pause_for_user,
    inputSchema: {
      page_id: pageIdSchema,
      reason: z.string().trim().min(1).max(500).describe("Short instruction explaining what the user needs to do"),
      mode: z.enum(["control", "input"]).optional().describe("control (default): expand the live interactive browser for login/2FA/CAPTCHA/clicking; input: show an in-thread input card and inject the user's text directly into the browser field without exposing the value to the model"),
      ref: z.string().trim().min(1).max(40).optional().describe("Target element ref from browser_snapshot to fill directly when mode is input"),
      selector: z.string().trim().min(1).max(500).optional().describe("Target CSS selector to fill directly when mode is input"),
      submit: z.boolean().optional().describe("Press Enter / submit the form after injecting the user's input (default false)"),
      secret: z.boolean().optional().describe("Mask the in-thread input field as a password (recommended for passwords, tokens, and 2FA codes)"),
      input_label: z.string().trim().min(1).max(120).optional().describe("Label for the in-thread input field when mode is input"),
      placeholder: z.string().trim().min(1).max(200).optional().describe("Placeholder text for the in-thread input field when mode is input")
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
  }, (input) => runTool(async () => {
    const mode = input.mode ?? "control";
    const result = await deps.browser.pauseForUser(
      input.page_id,
      input.reason,
      {
        mode,
        ...(input.ref ? { ref: input.ref } : {}),
        ...(input.selector ? { selector: input.selector } : {}),
        ...(input.submit !== undefined ? { submit: input.submit } : {}),
        ...(input.secret !== undefined ? { secret: input.secret } : {}),
        ...(input.input_label ? { inputLabel: input.input_label } : {}),
        ...(input.placeholder ? { placeholder: input.placeholder } : {})
      },
      context,
      requestSignal
    );
    if (result.outcome === "resumed") {
      if (mode === "input") {
        const target = result.filledTarget ?? "the target field";
        return `User entered the requested input directly into ${target} on ${result.page.id}${input.submit ? " and submitted" : ""} (value withheld from model for privacy). Call browser_snapshot or browser_screenshot to verify the page state.`;
      }
      return `User resumed browser session on ${result.page.id} (${result.page.url}). Call browser_snapshot to inspect the updated page.`;
    }
    if (result.outcome === "cancelled") {
      throw new Error(`User cancelled the browser pause request on ${result.page.id}.`);
    }
    throw new Error(`Browser pause request on ${result.page.id} timed out or was aborted before the user responded.`);
  }));
}
