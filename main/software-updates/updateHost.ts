import { constants } from "node:fs";
import { access, realpath } from "node:fs/promises";
import path from "node:path";
import { getStateDir } from "@main/noraPaths";
import type { UpdateMethodHost } from "@main/types/software-updates/service.types";

const allowed = (target: string, mode: number): Promise<boolean> => access(target, mode).then(() => true, () => false);

/** This computer, as far as choosing how to update a provider goes. */
export const updateMethodHost: UpdateMethodHost = {
  platform: process.platform,
  realPath: realpath,
  exists: (target) => allowed(target, constants.F_OK),
  canWrite: (target) => allowed(target, constants.W_OK),
  isManaged: (executable) => executable.startsWith(path.join(getStateDir(), "models") + path.sep)
};
