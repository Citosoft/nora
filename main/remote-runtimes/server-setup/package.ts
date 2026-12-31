import { readFile } from "node:fs/promises";
import path from "node:path";
import { isNodeError } from "@main/nodeErrors";

/** The packed server carried by this app, always its own version. `npm run build:server` makes it. */
export async function readServerPackage(appPath: string, version: string): Promise<Uint8Array> {
  try { return await readFile(path.join(appPath, "dist-server", `nora-server-${version}.tar.gz`)); }
  catch (error) {
    if (isNodeError(error) && error.code === "ENOENT") throw new Error("This build of Nora does not include the server. Run npm run build:server, then try again.");
    throw error;
  }
}
