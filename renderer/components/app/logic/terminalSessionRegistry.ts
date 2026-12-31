import { noraSystemClient } from "@/components/app/clients/noraSystemClient";
import { noraTerminalClient } from "@/components/app/clients/noraTerminalClient";
import { keybindingMatchesEvent } from "@/components/app/logic/keybindings/keybindingMatching";
import { getKeybindingSet } from "@/components/app/logic/keybindings/keybindingsStore";
import {
  deleteCachedTerminalViewportSize,
  getCachedTerminalViewportSize,
  setCachedTerminalViewportSize
} from "@/components/app/logic/terminalViewportSizeCache";
import { parseRemoteTerminalSession } from "@/components/app/logic/remote-workbench/terminalSessions";
import type { PreservedTerminalSessionEntry } from "@/components/app/types/terminalSessionRegistry.types";
import { FitAddon } from "@xterm/addon-fit";
import { Unicode11Addon } from "@xterm/addon-unicode11";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { Terminal as XtermTerminal, type ITheme } from "@xterm/xterm";

const DEFAULT_TERMINAL_FONT_SIZE = 12;
const DEFAULT_TERMINAL_LINE_HEIGHT = 1.0;
const MIN_FIT_VIEWPORT_PX = 16;
const DEFAULT_TERMINAL_SCROLLBACK = 2500;
const MAX_PENDING_HIDDEN_CHARS = 200_000;

interface InternalTerminalEntry extends PreservedTerminalSessionEntry {
  receiveLiveData: (data: string) => void;
}

const terminalSessionRegistry = new Map<string, InternalTerminalEntry>();

let unsubscribeOutput: (() => void) | null = null;

function createPreservedTerminalSessionEntry(
  sessionId: string,
  theme: ITheme,
  fontFamily: string
): InternalTerminalEntry {
  const mountElement = document.createElement("div");
  mountElement.className = "h-full w-full overflow-hidden";

  const terminal = new XtermTerminal({
    allowProposedApi: true,
    cols: 120,
    convertEol: false,
    cursorBlink: true,
    customGlyphs: true,
    disableStdin: false,
    fontFamily,
    fontSize: DEFAULT_TERMINAL_FONT_SIZE,
    lineHeight: DEFAULT_TERMINAL_LINE_HEIGHT,
    rows: 36,
    scrollback: DEFAULT_TERMINAL_SCROLLBACK,
    theme
  });

  const fitAddon = new FitAddon();
  const unicode11Addon = new Unicode11Addon();
  const webLinksAddon = new WebLinksAddon((_event, uri) => {
    void noraSystemClient.openExternalUrl(uri);
  });

  terminal.loadAddon(fitAddon);
  terminal.loadAddon(unicode11Addon);
  terminal.loadAddon(webLinksAddon);
  terminal.unicode.activeVersion = "11";

  const runtimeState = { canSendInput: false };
  let attachedViewportElement: HTMLDivElement | null = null;
  let isOpened = false;
  let isDisposed = false;
  let isVisible = true;
  let lastThemeKey = JSON.stringify(theme);
  let lastFontFamily = fontFamily;
  let lastSize = getCachedTerminalViewportSize(sessionId) ?? { cols: 0, rows: 0 };
  let replayCaptureBuckets: string[][] = [];
  let pendingHiddenChunks: string[] = [];
  let pendingHiddenLength = 0;

  const enqueueHiddenChunk = (data: string): void => {
    if (!data) {
      return;
    }
    if (data.length >= MAX_PENDING_HIDDEN_CHARS) {
      const trimmed = data.slice(data.length - MAX_PENDING_HIDDEN_CHARS);
      pendingHiddenChunks = [trimmed];
      pendingHiddenLength = trimmed.length;
      return;
    }
    pendingHiddenChunks.push(data);
    pendingHiddenLength += data.length;
    while (pendingHiddenLength > MAX_PENDING_HIDDEN_CHARS && pendingHiddenChunks.length > 0) {
      const overflow = pendingHiddenLength - MAX_PENDING_HIDDEN_CHARS;
      const head = pendingHiddenChunks[0];
      if (head.length <= overflow) {
        pendingHiddenChunks.shift();
        pendingHiddenLength -= head.length;
      } else {
        pendingHiddenChunks[0] = head.slice(overflow);
        pendingHiddenLength -= overflow;
      }
    }
  };

  const flushPendingHiddenChunks = (): void => {
    if (isDisposed || !pendingHiddenChunks.length) {
      return;
    }
    const payload = pendingHiddenChunks.length === 1 ? pendingHiddenChunks[0] : pendingHiddenChunks.join("");
    pendingHiddenChunks = [];
    pendingHiddenLength = 0;
    terminal.write(payload);
  };

  const ensureOpened = (): void => {
    if (isOpened || isDisposed || !mountElement.isConnected) {
      return;
    }

    terminal.open(mountElement);
    isOpened = true;
    terminal.options.cursorBlink = isVisible;
    if (isVisible) {
      flushPendingHiddenChunks();
    }

    if (typeof document !== "undefined" && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (isDisposed || !isOpened || !isVisible || !mountElement.isConnected) {
          return;
        }
        entry.applySize();
        if (terminal.rows > 0) {
          terminal.refresh(0, terminal.rows - 1);
        }
      });
    }
  };

  const entry: InternalTerminalEntry = {
    sessionId,
    terminal,
    liveEventCount: 0,
    lastAppliedResetVersion: null,
    receiveLiveData: (data: string) => {
      entry.liveEventCount += 1;
      for (const bucket of replayCaptureBuckets) {
        bucket.push(data);
      }
      if (!isVisible || !isOpened || !attachedViewportElement) {
        enqueueHiddenChunk(data);
        return;
      }
      terminal.write(data);
    },
    beginBufferReplayCapture: () => {
      const bucket: string[] = [];
      replayCaptureBuckets.push(bucket);
      let stopped = false;
      return () => {
        if (!stopped) {
          stopped = true;
          replayCaptureBuckets = replayCaptureBuckets.filter((item) => item !== bucket);
        }
        return bucket;
      };
    },
    attachToViewport: (viewportElement) => {
      if (attachedViewportElement === viewportElement && mountElement.parentElement === viewportElement) {
        ensureOpened();
        return;
      }

      mountElement.remove();
      viewportElement.replaceChildren(mountElement);
      attachedViewportElement = viewportElement;
      ensureOpened();
      if (isOpened && isVisible) {
        flushPendingHiddenChunks();
        if (terminal.rows > 0) {
          terminal.refresh(0, terminal.rows - 1);
        }
      }
    },
    detachFromViewport: () => {
      mountElement.remove();
      attachedViewportElement = null;
      if (!isDisposed && isOpened) {
        terminal.options.cursorBlink = false;
      }
    },
    isAttached: () => attachedViewportElement !== null,
    setVisible: (nextVisible: boolean) => {
      if (isDisposed || isVisible === nextVisible) {
        return;
      }
      isVisible = nextVisible;
      if (isOpened) {
        terminal.options.cursorBlink = nextVisible;
      }
      if (nextVisible && isOpened && attachedViewportElement) {
        flushPendingHiddenChunks();
        if (terminal.rows > 0) {
          terminal.refresh(0, terminal.rows - 1);
        }
      }
    },
    updateCanSendInput: (canSendInput) => {
      runtimeState.canSendInput = canSendInput;
    },
    updatePresentation: (nextTheme, nextFontFamily) => {
      const nextThemeKey = JSON.stringify(nextTheme);
      if (nextThemeKey !== lastThemeKey) {
        lastThemeKey = nextThemeKey;
        terminal.options.theme = nextTheme;
      }
      if (nextFontFamily !== lastFontFamily) {
        lastFontFamily = nextFontFamily;
        terminal.options.fontFamily = nextFontFamily;
      }
    },
    applySize: () => {
      if (isDisposed || !isOpened || !isVisible || !attachedViewportElement || !mountElement.isConnected) {
        return;
      }

      if (
        attachedViewportElement.clientWidth < MIN_FIT_VIEWPORT_PX ||
        attachedViewportElement.clientHeight < MIN_FIT_VIEWPORT_PX
      ) {
        return;
      }

      try {
        fitAddon.fit();
      } catch {
        return;
      }

      if (
        terminal.cols > 0 &&
        terminal.rows > 0 &&
        (terminal.cols !== lastSize.cols || terminal.rows !== lastSize.rows)
      ) {
        lastSize = { cols: terminal.cols, rows: terminal.rows };
        setCachedTerminalViewportSize(sessionId, lastSize);
        void noraTerminalClient.resizeTerminal(sessionId, terminal.cols, terminal.rows);
      }
    },
    dispose: () => {
      if (isDisposed) {
        return;
      }
      isDisposed = true;
      replayCaptureBuckets = [];
      pendingHiddenChunks = [];
      pendingHiddenLength = 0;
      deleteCachedTerminalViewportSize(sessionId);
      entry.detachFromViewport();
      terminal.dispose();
      terminalSessionRegistry.delete(sessionId);
      if (!terminalSessionRegistry.size) {
        unsubscribeOutput?.();
        unsubscribeOutput = null;
      }
    }
  };

  terminal.attachCustomKeyEventHandler((event) => {
    const { byId } = getKeybindingSet();
    const isCopy = event.type === "keydown" && keybindingMatchesEvent(byId.get("copy-terminal-selection"), event);
    const isPaste = event.type === "keydown" && keybindingMatchesEvent(byId.get("paste-into-terminal"), event);

    if (isCopy) {
      const selection = terminal.getSelection();
      if (selection) {
        void noraSystemClient.copyText(selection);
      }
      return false;
    }

    if (isPaste) {
      void noraSystemClient.readClipboardText().then((text) => {
        if (text && runtimeState.canSendInput) {
          void noraTerminalClient.sendTerminalInput(sessionId, text);
        }
      }).catch(() => {
        // ignore clipboard read failures
      });
      return false;
    }

    return true;
  });

  terminal.onData((data) => {
    if (!runtimeState.canSendInput) {
      return;
    }

    void noraTerminalClient.sendTerminalInput(sessionId, data);
  });

  return entry;
}

export function getPreservedTerminalSession(sessionId: string): PreservedTerminalSessionEntry | null {
  return terminalSessionRegistry.get(sessionId) ?? null;
}

export function getOrCreatePreservedTerminalSession(
  sessionId: string,
  theme: ITheme,
  fontFamily: string
): PreservedTerminalSessionEntry {
  const existing = terminalSessionRegistry.get(sessionId);
  if (existing) {
    existing.updatePresentation(theme, fontFamily);
    return existing;
  }

  const created = createPreservedTerminalSessionEntry(sessionId, theme, fontFamily);
  terminalSessionRegistry.set(sessionId, created);
  unsubscribeOutput ??= noraTerminalClient.onTerminalData(({ sessionId: targetId, data }) => {
    const entry = terminalSessionRegistry.get(targetId);
    if (entry) {
      entry.receiveLiveData(data);
    }
  });
  return created;
}

export function prunePreservedTerminalSessions(activeSessionIds: Iterable<string>): void {
  const activeIds = new Set(activeSessionIds);

  terminalSessionRegistry.forEach((entry, sessionId) => {
    // The snapshot this comes from never lists another computer's terminals.
    if (!activeIds.has(sessionId) && !parseRemoteTerminalSession(sessionId)) {
      entry.dispose();
    }
  });
}

/**
 * Frees a terminal's xterm instance and scrollback while nothing shows it. Safe because the main process keeps the
 * session's output: the next mount creates a fresh entry and replays that buffer. A terminal that is on screen
 * anywhere (tab, split or dock) is left alone.
 */
export function releaseDetachedTerminalSession(sessionId: string): void {
  const entry = terminalSessionRegistry.get(sessionId);
  if (entry && !entry.isAttached()) {
    entry.dispose();
  }
}
