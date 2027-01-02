import { execFile } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import type { SelfUpdateOptions } from "@main/types/server/selfUpdate.types";
import type { AppUpdates } from "@main/types/software-updates/service.types";
import { PUBLIC_SERVER_RELEASES_URL } from "@shared/updateRepository";
import { isNewerVersion } from "@shared/semanticVersion";
import { defaultServerDirectory } from "./paths";

const CHECK_MAX_AGE_MS = 30 * 60_000;
const CHECK_TIMEOUT_MS = 15_000;
const UNIT = "nora-server-update";
/** "<sha256>  nora-server-x.y.z.tar.gz", as `scripts/buildServer.mjs` writes it. */
const LATEST = /^[0-9a-f]{64} {2}nora-server-([0-9A-Za-z.-]+)\.tar\.gz$/;

/** A server updating itself from the published releases, which needs neither a desktop nor SSH. */
export function createSelfUpdate({ version, releases, readLatest, install, now }: SelfUpdateOptions): AppUpdates {
  let latest: string | null = null;
  let checkedAt: number | null = null;
  let installing = false;
  const check = async (): Promise<void> => {
    try { latest = LATEST.exec((await readLatest()).trim())?.[1] ?? null; }
    catch (error) { latest = null; console.warn("[server] latest version not known:", error instanceof Error ? error.message : error); }
    checkedAt = now();
  };
  return {
    check,
    async read() {
      if (checkedAt === null || now() - checkedAt > CHECK_MAX_AGE_MS) await check();
      const status = installing ? "downloading" : latest === null ? "unknown" : isNewerVersion(version, latest) ? "available" : "current";
      return { version, latest, status, releaseUrl: latest ? `${releases}/tag/v${latest}` : null };
    },
    download() {
      if (installing) return;
      installing = true;
      // A successful update replaces this process, so getting to the end means that it did not happen.
      void install().catch((error: unknown) => console.error("[server] update failed:", error instanceof Error ? error.message : error))
        .finally(() => { installing = false; });
    }
  };
}

/** Null unless this is the installed server, such as when it runs from a checkout. */
export function openSelfUpdate(version: string): AppUpdates | null {
  const packageRoot = path.join(__dirname, "..", "..", "..");
  const script = path.join(packageRoot, "setup.sh");
  const current = path.join(defaultServerDirectory(), "current");
  if (!existsSync(script) || !existsSync(current) || realpathSync(current) !== realpathSync(packageRoot)) return null;
  const releases = process.env.NORA_SERVER_RELEASES ?? PUBLIC_SERVER_RELEASES_URL;
  return createSelfUpdate({
    version, releases, now: Date.now,
    async readLatest() {
      const response = await fetch(`${releases}/latest/download/nora-server.sha256`, { signal: AbortSignal.timeout(CHECK_TIMEOUT_MS) });
      if (!response.ok) { await response.body?.cancel(); throw new Error(`The releases answered ${response.status}.`); }
      return response.text();
    },
    // In a unit of its own, because installing restarts this one and everything it started.
    async install() {
      await promisify(execFile)("systemd-run", ["--user", "--quiet", "--collect", "--wait", `--unit=${UNIT}`, "sh", script, "--update", "--releases", releases]);
    }
  });
}
