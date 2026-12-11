import { app, nativeImage, type NativeImage } from "electron";
import { isPathWithinComparableRoot } from "@shared/pathComparison";
import path from "node:path";

export function pathIsWithinAnyMount(projectPath: string, mountPoints: string[]): boolean {
  return mountPoints.some((mountPoint) =>
    isPathWithinComparableRoot(projectPath, mountPoint, { windows: process.platform === "win32" })
  );
}

const cachedAppIcons = new Map<string, NativeImage>();

export function getAppIcon(appDirname: string): NativeImage {
  const cached = cachedAppIcons.get(appDirname);
  if (cached) {
    return cached;
  }

  const iconCandidates =
    process.platform === "win32"
      ? [path.join(appDirname, "..", "renderer", "icon.ico")]
      : process.platform === "darwin"
        ? [
            path.join(process.resourcesPath, "icon.icns"),
            path.join(appDirname, "..", "renderer", "icon.icns"),
            path.join(appDirname, "..", "renderer", "icon.png")
          ]
        : [path.join(appDirname, "..", "renderer", "icon-256.png"), path.join(appDirname, "..", "renderer", "icon.png")];

  for (const candidate of iconCandidates) {
    const icon = nativeImage.createFromPath(candidate);
    if (!icon.isEmpty()) {
      cachedAppIcons.set(appDirname, icon);
      return icon;
    }
  }

  const empty = nativeImage.createEmpty();
  cachedAppIcons.set(appDirname, empty);
  return empty;
}

/**
 * Only unpackaged runs need this: a packaged app already shows its bundle icon, and decoding the .icns here
 * blocks the main thread for ~150ms on the startup path. The icon is read lazily so packaged runs never load it.
 */
export function applyMacDockIcon(getIcon: () => NativeImage): void {
  if (process.platform !== "darwin" || !app.dock || app.isPackaged) {
    return;
  }

  const icon = getIcon();
  if (!icon.isEmpty()) {
    app.dock.setIcon(icon);
  }
}

export function applyLinuxDesktopIdentity(): void {
  if (process.platform !== "linux") {
    return;
  }

  const desktopId = app.isPackaged ? "nora" : "nora-dev";
  // Electron reads CHROME_DESKTOP for the Wayland app ID; X11 uses the class switch.
  process.env.CHROME_DESKTOP = `${desktopId}.desktop`;
  app.commandLine.appendSwitch("class", desktopId);
}
