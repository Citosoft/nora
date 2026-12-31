import { systemPreferences } from "electron";
import type { DesktopPermissionState, DesktopPermissionsStatus } from "@shared/types/computer-use/computerUse.types";

/** Reads the macOS privacy grants for the running app; other platforms have no equivalent to report. */
export function readSystemPermissions(): DesktopPermissionsStatus {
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
