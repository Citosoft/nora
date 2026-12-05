import { randomUUID } from "node:crypto";
import { BrowserWindow, type WebContents } from "electron";
import { isAllowedBrowserGuestUrl } from "@main/helpers/webviewSecurity";
import { formatCdpAxTree } from "./axTreeFormatter";
import { createBrowserPausePrompts } from "./browserPausePrompts";
import type {
  BrowserCdpServiceOptions,
  BrowserConsoleEntry,
  BrowserConsoleLevel,
  BrowserControlService,
  BrowserOpenOptions,
  BrowserPageInfo,
  BrowserPageKind,
  BrowserScreenshotResult,
  BrowserSnapshotOptions,
  BrowserSnapshotResult,
  BrowserTargetInput,
  CdpAxNode
} from "@main/types/browser/browserCdp.types";

const MAX_CONSOLE_ENTRIES = 100;
const DEFAULT_VIEWPORT_WIDTH = 1280;
const DEFAULT_VIEWPORT_HEIGHT = 800;
const MAX_EVAL_OUTPUT_CHARS = 12_000;
const NAVIGATION_TIMEOUT_MS = 15_000;

interface ManagedPage {
  id: string;
  kind: BrowserPageKind;
  contents: WebContents;
  window?: BrowserWindow;
  projectId?: string | null;
  /** Set when this page was opened by `browser_open`; lets `browser_close` close it without touching user tabs. */
  agentTabId?: string;
  consoleEntries: BrowserConsoleEntry[];
  refs: Map<string, number>;
}

interface CdpBoxModelResponse {
  model?: { content?: number[] };
}

interface CdpResolveNodeResponse {
  object?: { objectId?: string };
}

interface CdpEvaluateResponse {
  result?: { type?: string; value?: unknown; description?: string };
  exceptionDetails?: { text?: string; exception?: { description?: string } };
}

interface CdpScreenshotResponse {
  data?: string;
}

interface CdpAxTreeResponse {
  nodes?: CdpAxNode[];
}

function mapConsoleLevel(level: number): BrowserConsoleLevel {
  if (level >= 3) return "error";
  if (level === 2) return "warning";
  if (level === 1) return "info";
  return "log";
}

function modifierBitmask(modifiers?: readonly string[]): number {
  let mask = 0;
  for (const raw of modifiers ?? []) {
    const key = raw.trim().toLowerCase();
    if (key === "alt" || key === "option") mask |= 1;
    else if (key === "control" || key === "ctrl") mask |= 2;
    else if (key === "meta" || key === "cmd" || key === "command") mask |= 4;
    else if (key === "shift") mask |= 8;
  }
  return mask;
}

function assertAllowedUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  const normalized = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) ? trimmed : `http://${trimmed}`;
  if (!isAllowedBrowserGuestUrl(normalized)) {
    throw new Error(`URL "${rawUrl}" is not allowed. Only http://, https://, and about:blank are supported.`);
  }
  return normalized;
}

function describePage(page: ManagedPage): BrowserPageInfo {
  const url = page.contents.isDestroyed() ? "" : page.contents.getURL();
  const title = page.contents.isDestroyed() ? "" : page.contents.getTitle();
  return { id: page.id, kind: page.kind, url: url || "about:blank", title: title || url || "Untitled" };
}

function formatEvalValue(value: unknown): string {
  if (value === undefined) return "undefined";
  if (typeof value === "string") return value.slice(0, MAX_EVAL_OUTPUT_CHARS);
  try {
    const serialized = JSON.stringify(value, null, 2);
    return serialized.length > MAX_EVAL_OUTPUT_CHARS
      ? `${serialized.slice(0, MAX_EVAL_OUTPUT_CHARS)}\n…(truncated)`
      : serialized;
  } catch {
    return String(value).slice(0, MAX_EVAL_OUTPUT_CHARS);
  }
}

async function ensureDebuggerAttached(contents: WebContents): Promise<void> {
  if (contents.isDestroyed()) throw new Error("Browser page has been closed.");
  if (!contents.debugger.isAttached()) {
    contents.debugger.attach("1.3");
  }
}

async function sendCdp<T>(contents: WebContents, method: string, params?: Record<string, unknown>): Promise<T> {
  await ensureDebuggerAttached(contents);
  return (await contents.debugger.sendCommand(method, params)) as T;
}

async function waitForPageLoad(contents: WebContents): Promise<void> {
  if (contents.isDestroyed() || !contents.isLoading()) return;
  await new Promise<void>((resolve) => {
    const finish = (): void => {
      clearTimeout(timer);
      contents.removeListener("did-stop-loading", finish);
      contents.removeListener("did-fail-load", finish);
      contents.removeListener("destroyed", finish);
      resolve();
    };
    const timer = setTimeout(finish, NAVIGATION_TIMEOUT_MS);
    contents.once("did-stop-loading", finish);
    contents.once("did-fail-load", finish);
    contents.once("destroyed", finish);
  });
}

function boxCenter(quad: readonly number[] | undefined): { x: number; y: number } | null {
  if (!quad || quad.length < 8) return null;
  const x = (quad[0] + quad[2] + quad[4] + quad[6]) / 4;
  const y = (quad[1] + quad[3] + quad[5] + quad[7]) / 4;
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}

/**
 * Electron CDP browser control service. Automatically tracks visible Nora `<webview>` tabs, opens visible
 * tabs in Nora's Browser section when the main window is available, and falls back to offscreen `BrowserWindow`
 * pages when running headlessly.
 */
export function createBrowserCdpService(serviceOptions: BrowserCdpServiceOptions = {}): BrowserControlService {
  const pages = new Map<string, ManagedPage>();
  const webviewWaiters: Array<(page: ManagedPage) => void> = [];
  const idleTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const activeOps = new Map<string, number>();
  const pausePrompts = createBrowserPausePrompts({ onChanged: serviceOptions.onBrowserPauseChanged });
  let nextOffscreenSeq = 0;

  function emitPageActivity(page: ManagedPage, action: string, active: boolean): void {
    if (page.contents.isDestroyed()) return;
    const info = describePage(page);
    serviceOptions.onBrowserActivity?.({
      pageId: page.id,
      webContentsId: page.contents.id,
      kind: page.kind,
      url: info.url,
      title: info.title,
      ...(page.projectId !== undefined ? { projectId: page.projectId } : {}),
      action,
      active,
      updatedAt: new Date().toISOString()
    });
  }

  async function withPageActivity<T>(page: ManagedPage, action: string, fn: () => Promise<T>): Promise<T> {
    const existingTimer = idleTimers.get(page.id);
    if (existingTimer) {
      clearTimeout(existingTimer);
      idleTimers.delete(page.id);
    }
    activeOps.set(page.id, (activeOps.get(page.id) ?? 0) + 1);
    emitPageActivity(page, action, true);
    try {
      return await fn();
    } finally {
      const remaining = Math.max(0, (activeOps.get(page.id) ?? 1) - 1);
      activeOps.set(page.id, remaining);
      if (remaining === 0) {
        const timer = setTimeout(() => {
          idleTimers.delete(page.id);
          if ((activeOps.get(page.id) ?? 0) === 0) {
            emitPageActivity(page, "", false);
          }
        }, 3_000);
        idleTimers.set(page.id, timer);
      }
    }
  }

  function attachConsoleListener(page: ManagedPage): void {
    page.contents.on("console-message", (_event, level, message, line, sourceId) => {
      page.consoleEntries.push({
        level: mapConsoleLevel(level),
        text: message,
        ...(sourceId ? { url: sourceId } : {}),
        ...(line > 0 ? { line } : {}),
        timestamp: new Date().toISOString()
      });
      if (page.consoleEntries.length > MAX_CONSOLE_ENTRIES) {
        page.consoleEntries.splice(0, page.consoleEntries.length - MAX_CONSOLE_ENTRIES);
      }
    });
    page.contents.once("destroyed", () => {
      pages.delete(page.id);
    });
  }

  function requirePage(pageId: string): ManagedPage {
    const page = pages.get(pageId);
    if (!page || page.contents.isDestroyed()) {
      pages.delete(pageId);
      throw new Error(`Browser page "${pageId}" was not found. Call browser_list_pages or browser_open first.`);
    }
    return page;
  }

  async function resolveElementCenter(page: ManagedPage, target: BrowserTargetInput): Promise<{ x: number; y: number; described: string }> {
    if (typeof target.x === "number" && typeof target.y === "number") {
      return { x: target.x, y: target.y, described: `(${Math.round(target.x)}, ${Math.round(target.y)})` };
    }
    if (target.ref) {
      const normalizedRef = target.ref.startsWith("@") ? target.ref : `@${target.ref}`;
      const backendNodeId = page.refs.get(normalizedRef);
      if (backendNodeId === undefined) {
        throw new Error(`Element ref "${normalizedRef}" is not in the latest snapshot for page "${page.id}". Call browser_snapshot first.`);
      }
      await sendCdp(page.contents, "DOM.enable");
      await sendCdp(page.contents, "DOM.scrollIntoViewIfNeeded", { backendNodeId }).catch(() => undefined);
      const box = await sendCdp<CdpBoxModelResponse>(page.contents, "DOM.getBoxModel", { backendNodeId }).catch(() => ({} as CdpBoxModelResponse));
      const center = boxCenter(box.model?.content);
      if (center) return { ...center, described: normalizedRef };
      throw new Error(`Element "${normalizedRef}" has no visible layout box.`);
    }
    if (target.selector) {
      const evalResult = await sendCdp<CdpEvaluateResponse>(page.contents, "Runtime.evaluate", {
        expression: `(() => {
          const el = document.querySelector(${JSON.stringify(target.selector)});
          if (!el) return null;
          el.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
          const rect = el.getBoundingClientRect();
          if (rect.width === 0 && rect.height === 0) return null;
          return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        })()`,
        returnByValue: true
      });
      const coords = evalResult.result?.value as { x?: number; y?: number } | null | undefined;
      if (coords && typeof coords.x === "number" && typeof coords.y === "number") {
        return { x: coords.x, y: coords.y, described: target.selector };
      }
      throw new Error(`No visible element matched CSS selector "${target.selector}".`);
    }
    throw new Error("Specify ref (from browser_snapshot), selector, or x/y coordinates.");
  }

  return {
    registerWebview(contents) {
      const id = `tab-${contents.id}`;
      if (pages.has(id)) return;
      const page: ManagedPage = { id, kind: "tab", contents, consoleEntries: [], refs: new Map() };
      pages.set(id, page);
      attachConsoleListener(page);
      const waiter = webviewWaiters.shift();
      waiter?.(page);
    },

    listPages() {
      const active: BrowserPageInfo[] = [];
      for (const [id, page] of pages.entries()) {
        if (page.contents.isDestroyed()) {
          pages.delete(id);
          continue;
        }
        active.push(describePage(page));
      }
      return active;
    },

    async openPage(rawUrl, options: BrowserOpenOptions = {}) {
      const url = assertAllowedUrl(rawUrl);

      // Mount a real live `<webview>` inside the floating AgentBrowserPeekCard (never yanking the user
      // out of their thread, while giving instant native 60fps rendering + real interaction on Expand/Pause).
      if (!options.headless && serviceOptions.openVisibleTab) {
        const agentTabId = randomUUID();
        const mountedTabPromise = new Promise<ManagedPage | null>((resolve) => {
          const onRegistered = (page: ManagedPage): void => {
            clearTimeout(timer);
            resolve(page);
          };
          const timer = setTimeout(() => {
            const idx = webviewWaiters.indexOf(onRegistered);
            if (idx >= 0) webviewWaiters.splice(idx, 1);
            resolve(null);
          }, 5_000);
          webviewWaiters.push(onRegistered);
        });

        const accepted = serviceOptions.openVisibleTab({ projectId: options.projectId ?? null, url, agentTabId });
        if (accepted) {
          const mountedTab = await mountedTabPromise;
          if (mountedTab && !mountedTab.contents.isDestroyed()) {
            mountedTab.agentTabId = agentTabId;
            mountedTab.projectId = options.projectId ?? null;
            return withPageActivity(mountedTab, `Opening ${url}…`, async () => {
              await waitForPageLoad(mountedTab.contents);
              return describePage(mountedTab);
            });
          }
        }
      }

      const width = Math.max(320, Math.min(options.width ?? DEFAULT_VIEWPORT_WIDTH, 2560));
      const height = Math.max(240, Math.min(options.height ?? DEFAULT_VIEWPORT_HEIGHT, 1600));
      nextOffscreenSeq += 1;
      const win = new BrowserWindow({
        width,
        height,
        show: false,
        webPreferences: {
          partition: "persist:nora-browser",
          offscreen: true,
          sandbox: true,
          contextIsolation: true,
          nodeIntegration: false
        }
      });
      const id = `offscreen-${nextOffscreenSeq}`;
      const page: ManagedPage = {
        id,
        kind: "offscreen",
        contents: win.webContents,
        window: win,
        projectId: options.projectId ?? null,
        consoleEntries: [],
        refs: new Map()
      };
      pages.set(id, page);
      attachConsoleListener(page);
      win.once("closed", () => {
        emitPageActivity(page, "", false);
        pages.delete(id);
      });
      return withPageActivity(page, `Opening ${url}…`, async () => {
        await win.loadURL(url);
        await waitForPageLoad(win.webContents);
        return describePage(page);
      });
    },

    async navigate(pageId, rawUrl) {
      const page = requirePage(pageId);
      const url = assertAllowedUrl(rawUrl);
      return withPageActivity(page, `Navigating to ${url}…`, async () => {
        await page.contents.loadURL(url);
        await waitForPageLoad(page.contents);
        page.refs.clear();
        return describePage(page);
      });
    },

    async snapshot(pageId, options: BrowserSnapshotOptions = {}): Promise<BrowserSnapshotResult> {
      const page = requirePage(pageId);
      return withPageActivity(page, "Inspecting page…", async () => {
        await sendCdp(page.contents, "Accessibility.enable");
        const response = await sendCdp<CdpAxTreeResponse>(page.contents, "Accessibility.getFullAXTree");
        const formatted = formatCdpAxTree(response.nodes ?? [], options);
        page.refs = formatted.refs;
        return {
          page: describePage(page),
          tree: formatted.tree,
          elementCount: formatted.elementCount,
          truncated: formatted.truncated
        };
      });
    },

    async click(pageId, target) {
      const page = requirePage(pageId);
      const label = target.ref ?? target.selector ?? (typeof target.x === "number" && typeof target.y === "number" ? `(${Math.round(target.x)}, ${Math.round(target.y)})` : "element");
      return withPageActivity(page, `Clicking ${label}…`, async () => {
        const { x, y, described } = await resolveElementCenter(page, target);
        await sendCdp(page.contents, "Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
        await sendCdp(page.contents, "Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
        await sendCdp(page.contents, "Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
        return { page: describePage(page), describedTarget: described };
      });
    },

    async fill(pageId, target, value, submit = false) {
      const page = requirePage(pageId);
      const label = target.ref ?? target.selector ?? "field";
      return withPageActivity(page, `Filling ${label}${submit ? " & submitting" : ""}…`, async () => {
        let describedTarget: string;
        let objectId: string | undefined;

        if (target.ref) {
          const normalizedRef = target.ref.startsWith("@") ? target.ref : `@${target.ref}`;
          const backendNodeId = page.refs.get(normalizedRef);
          if (backendNodeId === undefined) {
            throw new Error(`Element ref "${normalizedRef}" is not in the latest snapshot for page "${page.id}". Call browser_snapshot first.`);
          }
          await sendCdp(page.contents, "DOM.enable");
          await sendCdp(page.contents, "DOM.scrollIntoViewIfNeeded", { backendNodeId }).catch(() => undefined);
          const resolved = await sendCdp<CdpResolveNodeResponse>(page.contents, "DOM.resolveNode", { backendNodeId });
          objectId = resolved.object?.objectId;
          if (!objectId) throw new Error(`Could not resolve DOM node for "${normalizedRef}".`);
          describedTarget = normalizedRef;
        } else if (target.selector) {
          const resolved = await sendCdp<CdpResolveNodeResponse>(page.contents, "Runtime.evaluate", {
            expression: `document.querySelector(${JSON.stringify(target.selector)})`,
            returnByValue: false
          });
          objectId = resolved.object?.objectId;
          if (!objectId) throw new Error(`No element matched CSS selector "${target.selector}".`);
          describedTarget = target.selector;
        } else {
          throw new Error("Specify either ref (from browser_snapshot) or selector.");
        }

        const fillResult = await sendCdp<CdpEvaluateResponse>(page.contents, "Runtime.callFunctionOn", {
          objectId,
          arguments: [{ value }, { value: submit }],
          returnByValue: true,
          functionDeclaration: `function(nextValue, shouldSubmit) {
            this.scrollIntoView?.({ block: "center", inline: "center", behavior: "instant" });
            this.focus?.();
            if (this.isContentEditable) {
              this.textContent = nextValue;
              this.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: nextValue }));
            } else {
              const proto = this instanceof HTMLTextAreaElement
                ? HTMLTextAreaElement.prototype
                : this instanceof HTMLInputElement
                  ? HTMLInputElement.prototype
                  : Object.getPrototypeOf(this);
              const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
              if (setter) setter.call(this, nextValue);
              else this.value = nextValue;
              this.dispatchEvent(new Event("input", { bubbles: true }));
              this.dispatchEvent(new Event("change", { bubbles: true }));
            }
            if (shouldSubmit) {
              const keyInit = { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true };
              const downNotCanceled = this.dispatchEvent(new KeyboardEvent("keydown", keyInit));
              this.dispatchEvent(new KeyboardEvent("keypress", keyInit));
              this.dispatchEvent(new KeyboardEvent("keyup", keyInit));
              if (downNotCanceled && this.form) {
                if (typeof this.form.requestSubmit === "function") this.form.requestSubmit();
                else this.form.submit();
              }
            }
            return true;
          }`
        });

        if (fillResult.exceptionDetails) {
          const message = fillResult.exceptionDetails.exception?.description || fillResult.exceptionDetails.text || "Failed to fill element.";
          throw new Error(message);
        }

        return { page: describePage(page), describedTarget };
      });
    },

    async press(pageId, key, modifiers) {
      const page = requirePage(pageId);
      const comboLabel = modifiers && modifiers.length > 0 ? `${modifiers.join("+")}+${key}` : key;
      return withPageActivity(page, `Pressing ${comboLabel}…`, async () => {
        const mods = modifierBitmask(modifiers);
        const hasFocusRes = await sendCdp<CdpEvaluateResponse>(page.contents, "Runtime.evaluate", {
          expression: "document.hasFocus()",
          returnByValue: true
        }).catch(() => ({} as CdpEvaluateResponse));

        if (hasFocusRes.result?.value === true) {
          await sendCdp(page.contents, "Input.dispatchKeyEvent", { type: "rawKeyDown", key, modifiers: mods });
          if (key.length === 1) {
            await sendCdp(page.contents, "Input.dispatchKeyEvent", { type: "char", text: key, modifiers: mods });
          }
          await sendCdp(page.contents, "Input.dispatchKeyEvent", { type: "keyUp", key, modifiers: mods });
        } else {
          const keyCode = key === "Enter" ? 13 : key === "Escape" ? 27 : key === "Tab" ? 9 : key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0;
          const modSet = new Set((modifiers ?? []).map((m) => m.toLowerCase()));
          await sendCdp<CdpEvaluateResponse>(page.contents, "Runtime.evaluate", {
            expression: `(() => {
              const target = document.activeElement || document.body || document;
              const init = {
                key: ${JSON.stringify(key)},
                code: ${JSON.stringify(key.length === 1 ? `Key${key.toUpperCase()}` : key)},
                keyCode: ${keyCode},
                which: ${keyCode},
                altKey: ${modSet.has("alt") || modSet.has("option")},
                ctrlKey: ${modSet.has("control") || modSet.has("ctrl")},
                metaKey: ${modSet.has("meta") || modSet.has("cmd") || modSet.has("command")},
                shiftKey: ${modSet.has("shift")},
                bubbles: true,
                cancelable: true
              };
              const downNotCanceled = target.dispatchEvent(new KeyboardEvent("keydown", init));
              if (${key.length === 1 || key === "Enter"}) {
                target.dispatchEvent(new KeyboardEvent("keypress", init));
              }
              target.dispatchEvent(new KeyboardEvent("keyup", init));
              if (${key === "Enter"} && downNotCanceled && target instanceof HTMLElement && "form" in target && target.form) {
                if (typeof target.form.requestSubmit === "function") target.form.requestSubmit();
                else target.form.submit();
              }
            })()`,
            returnByValue: true
          });
        }
        return { page: describePage(page), key };
      });
    },

    async evaluate(pageId, expression) {
      const page = requirePage(pageId);
      return withPageActivity(page, "Running script…", async () => {
        const response = await sendCdp<CdpEvaluateResponse>(page.contents, "Runtime.evaluate", {
          expression,
          awaitPromise: true,
          returnByValue: true
        });
        if (response.exceptionDetails) {
          const message = response.exceptionDetails.exception?.description || response.exceptionDetails.text || "JavaScript evaluation threw an exception.";
          throw new Error(message);
        }
        const output = response.result?.value !== undefined
          ? formatEvalValue(response.result.value)
          : response.result?.description ?? "undefined";
        return { page: describePage(page), output };
      });
    },

    async screenshot(pageId, fullPage = false): Promise<BrowserScreenshotResult> {
      const page = requirePage(pageId);
      return withPageActivity(page, "Capturing screenshot…", async () => {
        const response = await sendCdp<CdpScreenshotResponse>(page.contents, "Page.captureScreenshot", {
          format: "png",
          captureBeyondViewport: fullPage
        });
        if (!response.data) throw new Error("Failed to capture browser screenshot.");
        let width = DEFAULT_VIEWPORT_WIDTH;
        let height = DEFAULT_VIEWPORT_HEIGHT;
        if (page.window && !page.window.isDestroyed()) {
          const bounds = page.window.getBounds();
          width = bounds.width;
          height = bounds.height;
        } else {
          const metrics = await sendCdp<CdpEvaluateResponse>(page.contents, "Runtime.evaluate", {
            expression: "({ width: window.innerWidth, height: window.innerHeight })",
            returnByValue: true
          }).catch(() => ({} as CdpEvaluateResponse));
          const val = metrics.result?.value as { width?: number; height?: number } | undefined;
          if (val && typeof val.width === "number" && val.width > 0 && typeof val.height === "number" && val.height > 0) {
            width = Math.round(val.width);
            height = Math.round(val.height);
          }
        }
        return {
          page: describePage(page),
          mimeType: "image/png",
          dataBase64: response.data,
          width,
          height
        };
      });
    },

    consoleLogs(pageId, limit = 50) {
      const page = requirePage(pageId);
      const bounded = Math.max(1, Math.min(limit, MAX_CONSOLE_ENTRIES));
      return page.consoleEntries.slice(-bounded);
    },

    async pauseForUser(pageId, reason, conversationIds, signal, pauseOptions = {}) {
      const page = requirePage(pageId);
      const mode = pauseOptions.mode ?? "control";
      const outcome = await pausePrompts.ask(
        {
          conversationIds,
          pageId: page.id,
          webContentsId: page.contents.id,
          mode,
          reason,
          ...(pauseOptions.inputLabel ? { inputLabel: pauseOptions.inputLabel } : {}),
          ...(pauseOptions.placeholder ? { placeholder: pauseOptions.placeholder } : {}),
          ...(pauseOptions.secret ? { secret: true } : {})
        },
        signal
      );
      if (outcome.kind !== "resumed") {
        return { page: describePage(page), outcome: outcome.kind };
      }

      if (mode === "input") {
        const value = outcome.userInput ?? "";
        const submit = pauseOptions.submit === true;
        if (pauseOptions.ref || pauseOptions.selector) {
          const filled = await this.fill(
            page.id,
            {
              ...(pauseOptions.ref ? { ref: pauseOptions.ref } : {}),
              ...(pauseOptions.selector ? { selector: pauseOptions.selector } : {})
            },
            value,
            submit
          );
          return { page: filled.page, outcome: "resumed", filledTarget: filled.describedTarget };
        }

        // No explicit ref/selector: fill the currently focused editable element (or the first visible input/textarea).
        const filled = await withPageActivity(page, "Entering user input…", async () => {
          const evalRes = await sendCdp<CdpEvaluateResponse>(page.contents, "Runtime.evaluate", {
            expression: `((nextValue, shouldSubmit) => {
              const isEditable = (el) => el && (
                el.isContentEditable ||
                el instanceof HTMLInputElement ||
                el instanceof HTMLTextAreaElement
              );
              let el = isEditable(document.activeElement) ? document.activeElement : null;
              if (!el) {
                el = document.querySelector("input:not([type=hidden]):not([disabled]), textarea:not([disabled]), [contenteditable=true]");
              }
              if (!el) return null;
              el.scrollIntoView?.({ block: "center", inline: "center", behavior: "instant" });
              el.focus?.();
              if (el.isContentEditable) {
                el.textContent = nextValue;
                el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: nextValue }));
              } else {
                const proto = el instanceof HTMLTextAreaElement
                  ? HTMLTextAreaElement.prototype
                  : el instanceof HTMLInputElement
                    ? HTMLInputElement.prototype
                    : Object.getPrototypeOf(el);
                const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
                if (setter) setter.call(el, nextValue);
                else el.value = nextValue;
                el.dispatchEvent(new Event("input", { bubbles: true }));
                el.dispatchEvent(new Event("change", { bubbles: true }));
              }
              if (shouldSubmit) {
                const keyInit = { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true };
                const downNotCanceled = el.dispatchEvent(new KeyboardEvent("keydown", keyInit));
                el.dispatchEvent(new KeyboardEvent("keypress", keyInit));
                el.dispatchEvent(new KeyboardEvent("keyup", keyInit));
                if (downNotCanceled && el.form) {
                  if (typeof el.form.requestSubmit === "function") el.form.requestSubmit();
                  else el.form.submit();
                }
              }
              return el.tagName.toLowerCase() + (el.name ? "[name=" + el.name + "]" : el.id ? "#" + el.id : "");
            })(${JSON.stringify(value)}, ${JSON.stringify(submit)})`,
            returnByValue: true
          });
          if (evalRes.exceptionDetails) {
            throw new Error(evalRes.exceptionDetails.exception?.description || evalRes.exceptionDetails.text || "Failed to enter user input into browser.");
          }
          const target = typeof evalRes.result?.value === "string" ? evalRes.result.value : null;
          if (!target) {
            throw new Error("No editable input field was found on the page. Pass ref or selector to browser_pause_for_user.");
          }
          return target;
        });
        return { page: describePage(page), outcome: "resumed", filledTarget: filled };
      }

      return { page: describePage(page), outcome: "resumed" };
    },

    resolvePause(promptId, outcome, userInput) {
      return pausePrompts.settle(
        promptId,
        outcome === "resumed" ? { kind: "resumed", ...(userInput !== undefined ? { userInput } : {}) } : { kind: "cancelled" }
      );
    },

    async closePage(pageId) {
      const page = pages.get(pageId);
      if (!page) return false;
      if (page.kind === "tab") {
        if (!page.agentTabId || !serviceOptions.closeVisibleTab) {
          throw new Error(`Page "${pageId}" is a user-opened browser tab and cannot be closed by an agent. Only pages opened via browser_open can be closed.`);
        }
        emitPageActivity(page, "", false);
        const timer = idleTimers.get(page.id);
        if (timer) {
          clearTimeout(timer);
          idleTimers.delete(page.id);
        }
        pages.delete(pageId);
        serviceOptions.closeVisibleTab({ agentTabId: page.agentTabId });
        return true;
      }
      emitPageActivity(page, "", false);
      const timer = idleTimers.get(page.id);
      if (timer) {
        clearTimeout(timer);
        idleTimers.delete(page.id);
      }
      pages.delete(pageId);
      if (page.window && !page.window.isDestroyed()) {
        page.window.destroy();
      }
      return true;
    },

    async closeAllOffscreen() {
      for (const [id, page] of [...pages.entries()]) {
        if (page.kind !== "offscreen") continue;
        pages.delete(id);
        if (page.window && !page.window.isDestroyed()) {
          page.window.destroy();
        }
      }
    }
  };
}
