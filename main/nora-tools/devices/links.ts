import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { installationIdSchema } from "@shared/remote-access/directory";
import { isNodeError } from "@main/nodeErrors";
import type { DeviceThreadLink, DeviceThreadLinks } from "@main/types/nora-tools/devices.types";

const id = z.string().min(1).max(512);
const fileSchema = z.object({ threads: z.array(z.object({
  conversationId: id, runtimeId: installationIdSchema, title: z.string().max(200), ownerId: id, ownerBotId: id.nullable(), access: z.enum(["read", "write"])
}).strict()) }).strict();
/** Old links only matter to threads still following them up; the threads themselves stay on their own computer. */
const LINKS_MAX = 500;

/** Threads this computer's agents started on other computers, in one small JSON file in Nora's state directory. */
export function createDeviceThreadLinks(directory: string): DeviceThreadLinks {
  const file = path.join(directory, "device-threads.json");
  let links: readonly DeviceThreadLink[] | null = null;
  const list = (): readonly DeviceThreadLink[] => links ??= read(file);
  return {
    list,
    add(link) {
      const next = [...list(), link].slice(-LINKS_MAX);
      const temporary = `${file}.${process.pid}.tmp`;
      fs.mkdirSync(directory, { recursive: true });
      fs.writeFileSync(temporary, JSON.stringify(fileSchema.parse({ threads: next })), "utf8");
      fs.renameSync(temporary, file);
      links = next;
    }
  };
}

function read(file: string): readonly DeviceThreadLink[] {
  try {
    const parsed = fileSchema.safeParse(JSON.parse(fs.readFileSync(file, "utf8")));
    if (parsed.success) return parsed.data.threads;
  } catch (error) {
    if (isNodeError(error) && error.code === "ENOENT") return [];
  }
  console.warn("Threads started on other devices could not be read, so agents cannot follow earlier ones up.");
  return [];
}
