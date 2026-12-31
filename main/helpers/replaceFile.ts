import { rename } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import type { ReplaceFileDeps } from "@main/types/replaceFile.types";

const ATTEMPTS = 60;
const LONGEST_WAIT_MS = 100;
const BUSY_CODES: ReadonlySet<string | undefined> = new Set(["EPERM", "EACCES", "EBUSY"]);

/** Moves a finished file over another. Windows refuses while anything has either one open, so it tries again there. */
export async function replaceFile(from: string, to: string, deps: ReplaceFileDeps = { platform: process.platform, rename, wait }): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try { return await deps.rename(from, to); }
    catch (error) {
      const busy = deps.platform === "win32" && BUSY_CODES.has((error as NodeJS.ErrnoException).code);
      if (!busy || attempt === ATTEMPTS) throw error;
      await deps.wait(Math.min(attempt * 10, LONGEST_WAIT_MS));
    }
  }
}
