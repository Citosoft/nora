import { noraTerminalClient } from "@/components/app/clients/noraTerminalClient";
import { usePaneVisible } from "@/components/app/hooks/usePaneVisible";
import { mergeTerminalReplayBuffer } from "@/components/app/logic/terminalBufferReplay";
import {
  getTerminalFontFamily,
  resolveTerminalTheme
} from "@/components/app/logic/terminalPresentation";
import {
  getOrCreatePreservedTerminalSession,
  getPreservedTerminalSession
} from "@/components/app/logic/terminalSessionRegistry";
import type {
  TerminalSubmitEnterMode,
  UseTerminalSessionArgs,
  UseTerminalSessionResult
} from "@/components/app/types/useTerminalSession.types";
import { Terminal as XtermTerminal } from "@xterm/xterm";
import { useEffect, useMemo, useRef } from "react";

async function submitTerminalEnter(
  sessionId: string,
  submitEnterMode: TerminalSubmitEnterMode
): Promise<void> {
  if (submitEnterMode === "window-enter") {
    await noraTerminalClient.sendWindowEnter();
    return;
  }

  await noraTerminalClient.sendTerminalInput(sessionId, "\r");
}

export function useTerminalSession({
  sessionId,
  resetVersion,
  focusVersion = 0,
  submission,
  canSendInput,
  resolvedTheme,
  terminalThemeId,
  terminalFontId,
  submitEnterMode
}: UseTerminalSessionArgs): UseTerminalSessionResult {
  const paneVisible = usePaneVisible();
  const paneVisibleRef = useRef(paneVisible);
  paneVisibleRef.current = paneVisible;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const terminalRef = useRef<XtermTerminal | null>(null);
  const lastSubmissionNonceRef = useRef<number | null>(null);
  const applySizeRef = useRef<(() => void) | null>(null);

  const terminalTheme = useMemo(() => {
    const rootStyles = getComputedStyle(document.documentElement);
    return resolveTerminalTheme(terminalThemeId, resolvedTheme, rootStyles);
  }, [resolvedTheme, terminalThemeId]);
  const fontFamily = useMemo(() => getTerminalFontFamily(terminalFontId), [terminalFontId]);

  const latestPresentationRef = useRef({ terminalTheme, fontFamily });
  latestPresentationRef.current = { terminalTheme, fontFamily };

  useEffect(() => {
    const containerElement = containerRef.current;
    const viewportElement = viewportRef.current;
    if (!containerElement || !viewportElement) {
      return;
    }

    const { terminalTheme: initialTheme, fontFamily: initialFontFamily } = latestPresentationRef.current;
    const entry = getOrCreatePreservedTerminalSession(sessionId, initialTheme, initialFontFamily);
    entry.setVisible(paneVisibleRef.current);
    entry.attachToViewport(viewportElement);
    terminalRef.current = entry.terminal;
    applySizeRef.current = entry.applySize;

    return () => {
      entry.setVisible(false);
      entry.detachFromViewport();
      applySizeRef.current = null;
      terminalRef.current = null;
    };
  }, [sessionId]);

  useEffect(() => {
    const containerElement = containerRef.current;
    const entry = getPreservedTerminalSession(sessionId);
    if (!containerElement || !entry) {
      return;
    }

    entry.setVisible(paneVisible);
    if (!paneVisible) {
      return;
    }

    let pendingRafId: number | null = null;
    const scheduleApplySize = (shouldFocus = false) => {
      if (pendingRafId !== null) {
        window.cancelAnimationFrame(pendingRafId);
      }
      pendingRafId = window.requestAnimationFrame(() => {
        pendingRafId = null;
        if (!paneVisibleRef.current) {
          return;
        }
        applySizeRef.current?.();
        if (shouldFocus) {
          entry.terminal.focus();
          entry.terminal.textarea?.focus();
        }
      });
    };

    scheduleApplySize(true);

    const resizeObserver = new ResizeObserver(() => {
      scheduleApplySize();
    });
    resizeObserver.observe(containerElement);

    const intersectionObserver = new IntersectionObserver((entries) => {
      if (entries.some((item) => item.isIntersecting)) {
        scheduleApplySize();
      }
    });
    intersectionObserver.observe(containerElement);

    const handleWindowResizeOrFocus = () => {
      scheduleApplySize();
    };

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        scheduleApplySize();
      }
    };

    window.addEventListener("resize", handleWindowResizeOrFocus);
    window.addEventListener("focus", handleWindowResizeOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      if (pendingRafId !== null) {
        window.cancelAnimationFrame(pendingRafId);
        pendingRafId = null;
      }
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      window.removeEventListener("resize", handleWindowResizeOrFocus);
      window.removeEventListener("focus", handleWindowResizeOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [sessionId, paneVisible]);

  useEffect(() => {
    const entry = getPreservedTerminalSession(sessionId);
    if (!entry) {
      return;
    }

    entry.updateCanSendInput(canSendInput);
    entry.updatePresentation(terminalTheme, fontFamily);
    if (!paneVisible) {
      return;
    }
    const rafId = window.requestAnimationFrame(() => {
      entry.applySize();
    });
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [sessionId, canSendInput, terminalTheme, fontFamily, paneVisible]);

  useEffect(() => {
    const entry = getPreservedTerminalSession(sessionId);
    if (!entry || entry.lastAppliedResetVersion === resetVersion) {
      return;
    }

    let cancelled = false;
    let rafId: number | null = null;
    const stopCapture = entry.beginBufferReplayCapture();

    void noraTerminalClient.getTerminalBuffer(sessionId).then((buffer) => {
      const inFlightLiveChunks = stopCapture();
      if (cancelled) {
        return;
      }

      const currentEntry = getPreservedTerminalSession(sessionId);
      if (!currentEntry || currentEntry !== entry) {
        return;
      }

      const replayContent = mergeTerminalReplayBuffer(buffer, inFlightLiveChunks);
      currentEntry.terminal.reset();
      if (replayContent) {
        currentEntry.terminal.write(replayContent);
      }
      currentEntry.lastAppliedResetVersion = resetVersion;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        if (!paneVisibleRef.current) {
          return;
        }
        currentEntry.applySize();
        currentEntry.terminal.focus();
        currentEntry.terminal.textarea?.focus();
      });
    }).catch(() => {
      stopCapture();
    });

    return () => {
      cancelled = true;
      stopCapture();
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [sessionId, resetVersion]);

  useEffect(() => {
    if (!submission || !canSendInput) {
      return;
    }

    if (lastSubmissionNonceRef.current === submission.nonce) {
      return;
    }

    lastSubmissionNonceRef.current = submission.nonce;
    void (async () => {
      const entry = getPreservedTerminalSession(sessionId);
      if (!entry) {
        return;
      }

      entry.terminal.focus();
      entry.terminal.textarea?.focus();
      await noraTerminalClient.sendTerminalInput(sessionId, submission.value);
      await new Promise((resolve) => window.setTimeout(resolve, 16));
      await submitTerminalEnter(sessionId, submitEnterMode);
    })();
  }, [sessionId, submission, canSendInput, submitEnterMode]);

  useEffect(() => {
    if (!paneVisible) {
      return;
    }
    const rafId = window.requestAnimationFrame(() => {
      if (!paneVisibleRef.current) {
        return;
      }
      applySizeRef.current?.();
      terminalRef.current?.focus();
      terminalRef.current?.textarea?.focus();
    });
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [focusVersion, paneVisible]);

  return {
    containerRef,
    viewportRef,
    terminalRef,
    terminalThemeBackground: terminalTheme.background || ""
  };
}
