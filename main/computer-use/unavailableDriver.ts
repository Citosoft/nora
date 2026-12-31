import type { ComputerUseDriver } from "@main/types/computer-use/driver.types";

async function unavailable(): Promise<never> {
  throw new Error("Desktop control is not available on this computer.");
}

/** Stands in on hosts without a desktop, such as a server, so callers need no special case. */
export const unavailableComputerUseDriver: ComputerUseDriver = {
  resolvedBinaryPath: () => null,
  isAvailable: () => false,
  checkPermissions: async () => ({ accessibility: "unknown", screenRecording: "unknown" }),
  listWindows: unavailable, getWindowState: unavailable, click: unavailable, typeText: unavailable, pressKey: unavailable, scroll: unavailable,
  close: async () => {}
};
