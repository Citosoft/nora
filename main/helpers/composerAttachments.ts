import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { COMPOSER_ATTACHMENT_MAX_BYTES } from "@shared/composerAttachments";
import type { ComposerAttachment } from "@shared/types/agentInput.types";
import type { TurnAttachmentReader } from "@main/types/execution/turnInput.types";
import { encodeImage, readImagePreview } from "./imagePreview";

const payloadSchema = z.object({
  name: z.string().min(1).max(255), mimeType: z.string().max(255),
  data: z.instanceof(Uint8Array).refine((data) => data.byteLength <= COMPOSER_ATTACHMENT_MAX_BYTES, "Files must be 20 MB or smaller.")
}).strict();

export async function saveComposerAttachment(payload: unknown, storageRoot: string): Promise<ComposerAttachment> {
  const parsed = payloadSchema.safeParse(payload);
  if (!parsed.success) throw new Error("This attachment could not be read. Choose a file of 20 MB or smaller.");
  const { name, mimeType, data } = parsed.data;
  const id = randomUUID();
  // Never let a supplied filename choose a directory or overwrite another attachment.
  const safeName = name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 160) || "attachment";
  const directory = path.join(storageRoot, "chat-attachments");
  await fs.mkdir(directory, { recursive: true });
  const filePath = path.join(directory, `${id}-${safeName}`);
  await fs.writeFile(filePath, data, { flag: "wx", mode: 0o600 });
  return { id, name, path: filePath, mimeType: mimeType || "application/octet-stream", size: data.byteLength };
}

/** The real path of a file directly inside Nora's attachment folder; anything else (including symlinks out) is refused. */
export async function resolveComposerAttachmentPath(filePath: unknown, storageRoot: string): Promise<string | null> {
  const parsed = z.string().min(1).max(32768).safeParse(filePath);
  if (!parsed.success) return null;
  try {
    const directory = await fs.realpath(path.join(storageRoot, "chat-attachments"));
    const resolved = await fs.realpath(parsed.data);
    return path.dirname(resolved) === directory ? resolved : null;
  } catch {
    return null;
  }
}

/** Only app-owned attachments may be decoded through the thumbnail IPC boundary. */
export async function readComposerAttachmentThumbnail(filePath: unknown, storageRoot: string): Promise<string | null> {
  const resolved = await resolveComposerAttachmentPath(filePath, storageRoot);
  if (!resolved) return null;
  // A missing or unsupported image must not prevent sending the original file.
  const preview = await readImagePreview(resolved, { maxEdge: 128, maxBytes: COMPOSER_ATTACHMENT_MAX_BYTES, quality: 75 });
  return preview?.dataUrl ?? null;
}

/** Longest edge Claude reads without downscaling; larger images only cost tokens and risk the per-image size limit. */
const MODEL_IMAGE_MAX_EDGE = 1568;

export function createTurnAttachmentReader(storageRoot: string): TurnAttachmentReader {
  return {
    resolve: (attachment) => resolveComposerAttachmentPath(attachment.path, storageRoot),
    encodeImage: async (filePath) => {
      const image = await encodeImage(filePath, { maxEdge: MODEL_IMAGE_MAX_EDGE, maxBytes: COMPOSER_ATTACHMENT_MAX_BYTES, quality: 85 });
      return image ? { mimeType: "image/webp", data: image.data.toString("base64") } : null;
    }
  };
}
