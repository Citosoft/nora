import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { systemPreferences } from "electron";
import type {
  DesktopPermissionState,
  DesktopPermissionsStatus,
  DesktopWindowInfo
} from "@shared/types/computer-use/computerUse.types";
import type {
  ComputerUseClickInput,
  ComputerUseDriver,
  ComputerUseKeyInput,
  ComputerUseScrollInput,
  ComputerUseTypeInput,
  ComputerUseWindowStateOptions,
  ComputerUseWindowStateResult
} from "@main/types/computer-use/driver.types";
import { getManagedCuaDriverDir, resolveCuaDriverBinary } from "./resolveCuaBinary";

const execFileAsync = promisify(execFile);
const MCP_CALL_TIMEOUT_MS = 30_000;
const PERMISSIONS_CHECK_TIMEOUT_MS = 5_000;

interface McpContentBlock {
  type?: string;
  text?: string;
  data?: string;
  mimeType?: string;
}

interface RawMcpCallResult {
  content?: readonly McpContentBlock[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

export interface CuaDriverOptions {
  getConfiguredPath: () => string | null;
}

function readMacFallbackPermissions(): DesktopPermissionsStatus {
  if (process.platform !== "darwin") {
    return { accessibility: "unknown", screenRecording: "unknown" };
  }
  let accessibility: DesktopPermissionState = "unknown";
  let screenRecording: DesktopPermissionState = "unknown";
  try {
    accessibility = systemPreferences.isTrustedAccessibilityClient(false) ? "granted" : "denied";
  } catch {
    accessibility = "unknown";
  }
  try {
    const status = systemPreferences.getMediaAccessStatus("screen");
    screenRecording = status === "granted" ? "granted" : status === "denied" || status === "restricted" ? "denied" : "unknown";
  } catch {
    screenRecording = "unknown";
  }
  return { accessibility, screenRecording };
}

function parsePermissionState(value: unknown): DesktopPermissionState {
  if (value === true || value === "granted" || value === "authorized") return "granted";
  if (value === false || value === "denied" || value === "restricted") return "denied";
  return "unknown";
}

function extractTextBlocks(result: RawMcpCallResult): string {
  const texts = (result.content ?? [])
    .filter((block): block is McpContentBlock & { text: string } => block.type === "text" && typeof block.text === "string")
    .map((block) => block.text);
  return texts.join("\n").trim();
}

function extractImageBlock(result: RawMcpCallResult): { data: string; mimeType: string } | null {
  for (const block of result.content ?? []) {
    if (block.type === "image" && typeof block.data === "string" && block.data.length > 0) {
      return { data: block.data, mimeType: block.mimeType ?? "image/png" };
    }
  }
  return null;
}

function parseWindowList(result: RawMcpCallResult): DesktopWindowInfo[] {
  const structuredWindows = result.structuredContent && Array.isArray(result.structuredContent.windows)
    ? result.structuredContent.windows
    : null;
  let items: unknown[] = structuredWindows ?? [];
  if (!structuredWindows) {
    try {
      const parsed: unknown = JSON.parse(extractTextBlocks(result));
      items = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === "object" && Array.isArray((parsed as { windows?: unknown }).windows)
          ? (parsed as { windows: unknown[] }).windows
          : [];
    } catch {
      items = [];
    }
  }
  const normalized: DesktopWindowInfo[] = [];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    if (record.kind === "window_sharing_indicator") continue;
    const rawId = record.window_id ?? record.windowId ?? record.id;
    const id = rawId !== undefined && rawId !== null ? String(rawId) : "";
    if (!id) continue;
    const appName = String(record.app_name ?? record.appName ?? record.app ?? record.owner ?? "Unknown App");
    const title = String(record.title ?? record.window_title ?? record.name ?? "");
    const pid = typeof record.pid === "number" ? record.pid : undefined;
    const focused = typeof record.focused === "boolean" ? record.focused : typeof record.is_focused === "boolean" ? record.is_focused : undefined;
    normalized.push({
      id,
      appName,
      title,
      ...(pid !== undefined ? { pid } : {}),
      ...(focused !== undefined ? { focused } : {})
    });
  }
  return normalized;
}

function parseIntegerId(value: string, label: string): number {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || String(parsed) !== value.trim()) {
    throw new Error(`Invalid ${label} "${value}": expected an integer id from desktop_list_windows.`);
  }
  return parsed;
}

function normalizeCuaKey(key: string): string {
  const lower = key.trim().toLowerCase();
  switch (lower) {
    case "enter": return "return";
    case "esc": return "escape";
    case "arrowup": return "up";
    case "arrowdown": return "down";
    case "arrowleft": return "left";
    case "arrowright": return "right";
    case "backspace": return "delete";
    case " ": return "space";
    default: return lower;
  }
}

function normalizeCuaModifiers(modifiers?: readonly string[]): string[] | undefined {
  if (!modifiers || modifiers.length === 0) return undefined;
  return modifiers.map((mod) => {
    const lower = mod.trim().toLowerCase();
    if (lower === "meta" || lower === "command") return "cmd";
    if (lower === "control") return "ctrl";
    if (lower === "alt") return "option";
    return lower;
  });
}

async function ensureMacBinarySigned(binaryPath: string): Promise<void> {
  if (process.platform !== "darwin") return;
  const managedDir = path.resolve(getManagedCuaDriverDir());
  const resolved = path.resolve(binaryPath);
  if (!resolved.startsWith(`${managedDir}${path.sep}`)) return;
  const valid = await execFileAsync("codesign", ["--verify", resolved]).then(() => true, () => false);
  if (!valid) {
    await execFileAsync("codesign", ["--force", "--sign", "-", resolved]).catch(() => undefined);
  }
}

/**
 * `ComputerUseDriver` backed by the `cua-driver` Rust binary (`cua-driver mcp` over stdio).
 * Connects lazily on first desktop call and normalizes all driver payloads into Nora domain types.
 */
export function createCuaComputerUseDriver(options: CuaDriverOptions): ComputerUseDriver {
  let activePath: string | null = null;
  let sessionPromise: Promise<{ client: Client; transport: StdioClientTransport; toolNames: Set<string> }> | null = null;
  const windowCache = new Map<string, DesktopWindowInfo>();

  function resolvedBinaryPath(): string | null {
    return resolveCuaDriverBinary({ configuredPath: options.getConfiguredPath() });
  }

  async function close(): Promise<void> {
    const current = sessionPromise;
    sessionPromise = null;
    activePath = null;
    if (!current) return;
    await current.then(async ({ client, transport }) => {
      await client.close().catch(() => undefined);
      await transport.close().catch(() => undefined);
    }, () => undefined);
  }

  async function ensureSession(): Promise<{ client: Client; toolNames: Set<string> }> {
    const binaryPath = resolvedBinaryPath();
    if (!binaryPath) {
      throw new Error("cua-driver is not installed. Click Install cua-driver in Settings → Computer Use.");
    }
    if (sessionPromise && activePath !== binaryPath) {
      await close();
    }
    if (!sessionPromise) {
      activePath = binaryPath;
      const pending = (async () => {
        await ensureMacBinarySigned(binaryPath);
        const mcpArgs = ["mcp", "--direct", "--embedded", "--host-bundle-id", "com.citosoft.nora"];
        const transport = new StdioClientTransport({
          command: binaryPath,
          args: mcpArgs,
          stderr: "pipe"
        });
        const stderrChunks: string[] = [];
        transport.stderr?.on("data", (chunk: Buffer) => {
          stderrChunks.push(chunk.toString("utf8"));
          if (stderrChunks.length > 20) stderrChunks.shift();
        });
        const client = new Client({ name: "nora-computer-use", version: "1.0.0" });
        try {
          await client.connect(transport, { signal: AbortSignal.timeout(MCP_CALL_TIMEOUT_MS) });
          const listed = await client.listTools(undefined, { signal: AbortSignal.timeout(MCP_CALL_TIMEOUT_MS) });
          const toolNames = new Set(listed.tools.map((tool) => tool.name));
          return { client, transport, toolNames };
        } catch (error) {
          const detail = stderrChunks.join("").trim();
          const base = error instanceof Error ? error.message : String(error);
          throw new Error(detail ? `${base} (${detail})` : base);
        }
      })();
      sessionPromise = pending;
      pending.catch(() => {
        if (sessionPromise === pending) {
          sessionPromise = null;
          activePath = null;
        }
      });
    }
    const { client, toolNames } = await sessionPromise;
    return { client, toolNames };
  }

  async function callFirstMatchingTool(candidates: readonly string[], args: Record<string, unknown>): Promise<RawMcpCallResult> {
    const { client, toolNames } = await ensureSession();
    const chosen = candidates.find((name) => toolNames.has(name));
    if (!chosen) {
      throw new Error(`cua-driver does not expose any of [${candidates.join(", ")}]. Available tools: ${[...toolNames].join(", ") || "(none)"}.`);
    }
    const raw = await client.callTool(
      { name: chosen, arguments: args },
      undefined,
      { signal: AbortSignal.timeout(MCP_CALL_TIMEOUT_MS) }
    );
    const result = raw as RawMcpCallResult;
    if (result.isError) {
      const message = extractTextBlocks(result) || `cua-driver tool "${chosen}" failed.`;
      throw new Error(message);
    }
    return result;
  }

  async function listWindows(): Promise<DesktopWindowInfo[]> {
    const result = await callFirstMatchingTool(["list_windows", "get_windows", "list_apps"], {});
    const windows = parseWindowList(result);
    windowCache.clear();
    for (const win of windows) {
      windowCache.set(win.id, win);
    }
    return windows;
  }

  async function resolveWindowTarget(windowId: string): Promise<{ window: DesktopWindowInfo; numericWindowId: number; pid: number }> {
    const numericWindowId = parseIntegerId(windowId, "window_id");
    let win = windowCache.get(windowId);
    if (!win || win.pid === undefined) {
      await listWindows();
      win = windowCache.get(windowId);
    }
    if (!win || win.pid === undefined) {
      throw new Error(`Window "${windowId}" was not found. Call desktop_list_windows to refresh open window IDs.`);
    }
    return { window: win, numericWindowId, pid: win.pid };
  }

  return {
    resolvedBinaryPath,
    isAvailable: () => resolvedBinaryPath() !== null,

    async checkPermissions(): Promise<DesktopPermissionsStatus> {
      const binaryPath = resolvedBinaryPath();
      if (!binaryPath) {
        return readMacFallbackPermissions();
      }
      try {
        await ensureMacBinarySigned(binaryPath);
        const { stdout } = await execFileAsync(binaryPath, ["permissions", "status", "--json"], {
          timeout: PERMISSIONS_CHECK_TIMEOUT_MS
        });
        const parsed: unknown = JSON.parse(stdout);
        if (parsed && typeof parsed === "object") {
          const record = parsed as Record<string, unknown>;
          return {
            accessibility: parsePermissionState(record.accessibility),
            screenRecording: parsePermissionState(record.screen_recording ?? record.screenRecording)
          };
        }
      } catch {
        // Fall back to Electron's OS permission check when the CLI check is unavailable.
      }
      return readMacFallbackPermissions();
    },

    listWindows,

    async getWindowState(windowId: string, stateOptions: ComputerUseWindowStateOptions = {}): Promise<ComputerUseWindowStateResult> {
      const { window: win, numericWindowId, pid } = await resolveWindowTarget(windowId);
      const args: Record<string, unknown> = {
        pid,
        window_id: numericWindowId,
        include_screenshot: stateOptions.includeScreenshot === true,
        ...(stateOptions.query ? { query: stateOptions.query } : {})
      };
      const result = await callFirstMatchingTool(["get_window_state"], args);
      const text = extractTextBlocks(result);
      const image = extractImageBlock(result);
      return {
        window: win,
        tree: text || "(empty window state)",
        ...(image ? { screenshotBase64: image.data, screenshotMimeType: image.mimeType } : {})
      };
    },

    async click(input: ComputerUseClickInput): Promise<string> {
      const { numericWindowId, pid } = await resolveWindowTarget(input.windowId);
      const targetArgs: Record<string, unknown> = input.elementToken
        ? { element_token: input.elementToken }
        : {
            pid,
            window_id: numericWindowId,
            ...(typeof input.x === "number" ? { x: input.x } : {}),
            ...(typeof input.y === "number" ? { y: input.y } : {})
          };

      if (input.doubleClick) {
        const result = await callFirstMatchingTool(["double_click", "click"], targetArgs);
        return extractTextBlocks(result) || `Double-clicked in window ${input.windowId}.`;
      }
      if (input.button === "right") {
        const result = await callFirstMatchingTool(["right_click", "click"], targetArgs);
        return extractTextBlocks(result) || `Right-clicked in window ${input.windowId}.`;
      }
      const args: Record<string, unknown> = {
        ...targetArgs,
        ...(input.button ? { button: input.button } : {})
      };
      const result = await callFirstMatchingTool(["click", "click_element"], args);
      return extractTextBlocks(result) || `Clicked in window ${input.windowId}.`;
    },

    async typeText(input: ComputerUseTypeInput): Promise<string> {
      const { numericWindowId, pid } = await resolveWindowTarget(input.windowId);
      const args: Record<string, unknown> = input.elementToken
        ? { element_token: input.elementToken, text: input.text }
        : { pid, window_id: numericWindowId, text: input.text };
      const result = await callFirstMatchingTool(["type_text", "type"], args);
      if (input.submit) {
        await callFirstMatchingTool(["press_key"], { pid, window_id: numericWindowId, key: "return" });
      }
      return extractTextBlocks(result) || `Typed ${input.text.length} characters into window ${input.windowId}.`;
    },

    async pressKey(input: ComputerUseKeyInput): Promise<string> {
      const { numericWindowId, pid } = await resolveWindowTarget(input.windowId);
      const modifiers = normalizeCuaModifiers(input.modifiers);
      const args: Record<string, unknown> = {
        pid,
        window_id: numericWindowId,
        key: normalizeCuaKey(input.key),
        ...(modifiers ? { modifiers } : {})
      };
      const result = await callFirstMatchingTool(["press_key"], args);
      return extractTextBlocks(result) || `Pressed ${input.key} in window ${input.windowId}.`;
    },

    async scroll(input: ComputerUseScrollInput): Promise<string> {
      const { numericWindowId, pid } = await resolveWindowTarget(input.windowId);
      const dx = input.deltaX ?? 0;
      const dy = input.deltaY;
      const useHorizontal = Math.abs(dx) > Math.abs(dy);
      const direction = useHorizontal ? (dx > 0 ? "right" : "left") : (dy >= 0 ? "down" : "up");
      const rawMagnitude = Math.abs(useHorizontal ? dx : dy);
      const amount = Math.max(1, Math.min(50, Math.round(rawMagnitude >= 30 ? rawMagnitude / 40 : rawMagnitude || 3)));
      const args: Record<string, unknown> = {
        direction,
        amount,
        ...(input.elementToken
          ? { element_token: input.elementToken }
          : {
              pid,
              window_id: numericWindowId,
              ...(typeof input.x === "number" ? { x: input.x } : {}),
              ...(typeof input.y === "number" ? { y: input.y } : {})
            })
      };
      const result = await callFirstMatchingTool(["scroll"], args);
      return extractTextBlocks(result) || `Scrolled ${direction} (${amount}) in window ${input.windowId}.`;
    },

    close
  };
}
