import type { WindowStateEventTarget, WindowStateTarget } from "@main/types/windowLifecycle.types";
import type { WindowCornerMode, WindowState } from "@shared/ipc/types/systemGateway.types";
import { BrowserWindow } from "electron";
import fs from "node:fs";

export function getWindowState(
  mainWindow: WindowStateTarget | null,
  cornerMode: WindowCornerMode = "none",
  platform: NodeJS.Platform = process.platform
): WindowState {
  const isAlive = Boolean(mainWindow && !mainWindow.isDestroyed());
  return {
    isMaximized: isAlive ? mainWindow!.isMaximized() : false,
    isFullScreen: isAlive ? mainWindow!.isFullScreen() : false,
    platform,
    cornerMode
  };
}

export function focusMainWindow(mainWindow: BrowserWindow | null): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }

  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.show();
  mainWindow.focus();
}

export function attachWindowStateListeners(window: WindowStateEventTarget, onStateChanged: () => void): void {
  window.on("maximize", onStateChanged);
  window.on("unmaximize", onStateChanged);
  window.on("enter-full-screen", onStateChanged);
  window.on("leave-full-screen", onStateChanged);
  window.on("restore", onStateChanged);
}

interface WatchRendererDistOptions {
  rendererDir: string;
  getMainWindow: () => BrowserWindow | null;
}

export function watchRendererDist({
  rendererDir,
  getMainWindow
}: WatchRendererDistOptions): () => void {
  let reloadTimer: NodeJS.Timeout | null = null;

  const scheduleReload = (): void => {
    if (reloadTimer) {
      clearTimeout(reloadTimer);
    }

    reloadTimer = setTimeout(() => {
      reloadTimer = null;
      const mainWindow = getMainWindow();
      if (!mainWindow || mainWindow.isDestroyed()) {
        return;
      }
      void mainWindow.webContents.reloadIgnoringCache();
    }, 120);
  };

  const watcher = fs.watch(rendererDir, (_eventType, fileName) => {
    const changed = typeof fileName === "string" ? fileName : "";
    if (!["bundle.js", "styles.css", "index.html"].includes(changed)) {
      return;
    }
    scheduleReload();
  });

  return () => {
    if (reloadTimer) {
      clearTimeout(reloadTimer);
    }
    watcher.close();
  };
}

interface ShutdownMainWindowOptions {
  getMainWindow: () => BrowserWindow | null;
  getIsClosing: () => boolean;
  setIsClosing: (nextValue: boolean) => void;
  notifyAppClosingProgress: (payload: { detail: string; command: string | null }) => void;
  stopAllAgentsGracefully: (onProgress: (payload: { detail: string; command: string | null }) => void) => Promise<void>;
}

export async function shutdownMainWindow({
  getMainWindow,
  getIsClosing,
  setIsClosing,
  notifyAppClosingProgress,
  stopAllAgentsGracefully
}: ShutdownMainWindowOptions): Promise<void> {
  if (getIsClosing()) {
    return;
  }

  setIsClosing(true);
  try {
    notifyAppClosingProgress({
      detail: "Waiting for agents to shut down safely before exiting...",
      command: "interrupt -> exit"
    });
    await stopAllAgentsGracefully((payload) => {
      notifyAppClosingProgress(payload);
    });
  } catch (error) {
    console.error("Failed to stop agents gracefully before shutdown.", error);
  } finally {
    const mainWindow = getMainWindow();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.destroy();
    }
  }
}
