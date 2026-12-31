import { app } from "electron";
import { checkForAppUpdate, downloadAppUpdate, getAutoUpdateStatus } from "@main/autoUpdates";
import { getLinuxUpdateStatus } from "@main/linuxUpdates";
import type { AppUpdates } from "@main/types/software-updates/service.types";
import type { AutoUpdateStatus } from "@shared/appTypes";
import type { AppSoftware } from "@shared/types/software-updates/software.types";

const STATUS: Record<AutoUpdateStatus["kind"], AppSoftware["status"]> = {
  available: "available", downloading: "downloading", downloaded: "ready", installing: "ready", "up-to-date": "current", idle: "unknown", checking: "unknown", error: "unknown", unsupported: "unknown"
};

/** Linux packages update through the system's own package manager, which only the person there can run. */
async function readLinux(): Promise<AppSoftware> {
  const status = await getLinuxUpdateStatus();
  const version = status.currentVersion;
  switch (status.kind) {
    case "available": return { version, latest: status.latestVersion, status: "manual", releaseUrl: status.releaseUrl };
    case "up-to-date": return { version, latest: status.latestVersion, status: "current", releaseUrl: null };
    case "error": case "unsupported": return { version, latest: null, status: "unknown", releaseUrl: null };
  }
}

let linux: { at: number; reading: Promise<AppSoftware> } | null = null;
const LINUX_MAX_AGE_MS = 30 * 60_000;

/** Nora's own updater on a desktop. Restarting to install stays with the person at the computer. */
export const desktopAppUpdates: AppUpdates = {
  async read() {
    if (process.platform === "linux") {
      if (!linux || Date.now() - linux.at > LINUX_MAX_AGE_MS) linux = { at: Date.now(), reading: readLinux() };
      return linux.reading;
    }
    const status = getAutoUpdateStatus();
    return { version: app.getVersion(), latest: "latestVersion" in status ? status.latestVersion ?? null : null, status: STATUS[status.kind],
      releaseUrl: "releaseUrl" in status ? status.releaseUrl ?? null : null };
  },
  async check() {
    if (process.platform === "linux") linux = null;
    else await checkForAppUpdate();
  },
  download: downloadAppUpdate
};
