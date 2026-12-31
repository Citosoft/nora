import { normalizeGlassIntensity } from "@shared/appearance/glassIntensity";
import type { WindowState } from "@shared/ipc/types/systemGateway.types";
import type { WindowAppearancePayload, WindowAppearanceResult } from "@shared/types/appearance/glassIntensity.types";
import { ipcMain, type BrowserWindow } from "electron";

interface RegisterWindowIpcDeps {
  getMainWindow: () => BrowserWindow | null;
  getWindowState: () => WindowState;
  applyWindowAppearance: (payload: WindowAppearancePayload) => WindowAppearanceResult;
}

function parseWindowAppearancePayload(input: unknown): WindowAppearancePayload | null {
  if (!input || typeof input !== "object") {
    return null;
  }
  const candidate = input as Partial<WindowAppearancePayload>;
  const themeMode =
    candidate.themeMode === "system" || candidate.themeMode === "light" || candidate.themeMode === "dark"
      ? candidate.themeMode
      : "system";
  const resolvedTheme = candidate.resolvedTheme === "light" ? "light" : "dark";
  return {
    glassIntensity: normalizeGlassIntensity(candidate.glassIntensity),
    themeMode,
    resolvedTheme
  };
}

export function registerWindowIpc({ getMainWindow, getWindowState, applyWindowAppearance }: RegisterWindowIpcDeps): void {
  ipcMain.handle("window:set-appearance", (_event, payload: unknown): WindowAppearanceResult => {
    const parsed = parseWindowAppearancePayload(payload);
    return parsed ? applyWindowAppearance(parsed) : { requiresRestart: false };
  });
  ipcMain.handle("window:minimize", () => {
    getMainWindow()?.minimize();
  });
  ipcMain.handle("window:send-enter", () => {
    const mainWindow = getMainWindow();
    if (!mainWindow || mainWindow.isDestroyed()) {
      return;
    }

    mainWindow.focus();
    mainWindow.webContents.focus();
    mainWindow.webContents.sendInputEvent({
      type: "rawKeyDown",
      keyCode: "Enter"
    });
    mainWindow.webContents.sendInputEvent({
      type: "char",
      keyCode: "\r"
    });
    mainWindow.webContents.sendInputEvent({
      type: "keyDown",
      keyCode: "Enter"
    });
    mainWindow.webContents.sendInputEvent({
      type: "keyUp",
      keyCode: "Enter"
    });
  });
  ipcMain.handle("window:toggle-maximize", () => {
    const mainWindow = getMainWindow();
    if (!mainWindow) {
      return getWindowState();
    }

    if (mainWindow.isFullScreen()) {
      mainWindow.setFullScreen(false);
    } else if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }

    return getWindowState();
  });
  ipcMain.handle("window:close", () => {
    getMainWindow()?.close();
  });
}
