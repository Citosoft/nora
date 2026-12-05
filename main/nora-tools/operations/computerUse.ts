import type { DesktopWindowInfo } from "@shared/types/computer-use/computerUse.types";
import type { NoraComputerUseOperations } from "@main/types/nora-tools/noraTools.types";
import type { NoraToolOperationOptions } from "@main/types/nora-tools/operations.types";

function unavailable(): never {
  throw new Error("OS Desktop Computer Use is unavailable in this environment.");
}

export function formatDesktopWindowList(windows: readonly DesktopWindowInfo[]): string {
  if (!windows.length) {
    return "No desktop windows were reported by cua-driver.";
  }
  return windows
    .map((win) => {
      const details = [
        `window_id ${win.id}`,
        win.pid !== undefined ? `pid ${win.pid}` : null,
        win.focused ? "focused" : null
      ].filter((part): part is string => !!part);
      return `- ${win.appName}${win.title ? `: ${win.title}` : ""} (${details.join("; ")})`;
    })
    .join("\n");
}

export function createComputerUseOperations(options: NoraToolOperationOptions): NoraComputerUseOperations {
  const service = options.computerUse;
  const requireService = () => {
    if (!service) unavailable();
    return service;
  };
  return {
    listWindows: (context) => requireService().listWindows(context),
    getWindowState: (windowId, stateOptions, context, signal) => requireService().getWindowState(windowId, stateOptions, context, signal),
    click: (input, context, signal) => requireService().click(input, context, signal),
    typeText: (input, context, signal) => requireService().typeText(input, context, signal),
    pressKey: (input, context, signal) => requireService().pressKey(input, context, signal),
    scroll: (input, context, signal) => requireService().scroll(input, context, signal)
  };
}
