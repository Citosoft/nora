import { BrowserWindow } from "electron";
import { access, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { ACCOUNT_ORIGIN } from "./assets";
import { migrateStorage } from "./migrateStorage";

const entriesSchema = z.array(z.tuple([z.string(), z.string()]));

const fileExists = (path: string) => access(path).then(() => true, () => false);

/**
 * A temporary, invisible window without a preload copies existing local preferences. That window costs a whole
 * renderer process and delays the main window's load, so a marker file beside the renderer's storage (both live in
 * userData and are cleared together) lets every launch after the first skip it.
 */
export async function restoreStorage(rendererDirectory: string, completionMarkerPath: string, origin: string = ACCOUNT_ORIGIN): Promise<void> {
  if (await fileExists(completionMarkerPath)) return;
  const window = new BrowserWindow({ show: false, webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } });
  const current = `${origin}/storage-migration`;
  const read = async () => {
    const input: unknown = await window.webContents.executeJavaScript("Object.entries(localStorage)");
    return entriesSchema.parse(input);
  };
  try {
    await migrateStorage({
      async readCurrent() { await window.loadURL(current); return read(); },
      async readLegacy() {
        await window.loadFile(join(rendererDirectory, "index.html"), { query: { "nora-storage-migration": "1" } });
        return read();
      },
      async writeCurrent(entries) {
        await window.loadURL(current);
        // JSON is inserted as a JavaScript literal, never as HTML or shell text.
        await window.webContents.executeJavaScript(`for (const [key, value] of ${JSON.stringify(entries)}) localStorage.setItem(key, value);`);
      }
    });
    await writeFile(completionMarkerPath, "1");
  } finally { window.destroy(); }
}
