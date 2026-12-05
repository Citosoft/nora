import type { CodexLocalImageInput } from "@main/types/execution/codex.types";
import type { TurnImageEncoder } from "@main/types/execution/turnInput.types";

/** Formats the OpenAI image input accepts; anything else stays a file path the agent can open with its tools. */
const CODEX_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);

export const codexLocalImage: TurnImageEncoder<CodexLocalImageInput> = async (attachment, path) =>
  CODEX_IMAGE_TYPES.has(attachment.mimeType) ? { type: "localImage", path } : null;
