import type { ComposerAttachment } from "@shared/types/agentInput.types";
import type { ThreadReference } from "@shared/types/conversation/references.types";
import type { MessageAttachments } from "@shared/types/conversation/messageAttachments.types";
import type { ProviderImageData, ProviderTurnInput, TurnAttachmentReader, TurnImageEncoder } from "@main/types/execution/turnInput.types";

function fileLine(file: ComposerAttachment, path: string | null): string {
  return `- ${JSON.stringify(file.name)} (${file.mimeType}): ${path ? JSON.stringify(path) : "no longer available"}`;
}

function referenceLine(reference: ThreadReference): string {
  return `- ${JSON.stringify(reference.title)} (captured ${reference.capturedAt}): ${JSON.stringify(reference.indexPath)}`;
}

/**
 * Shapes a user message for one runtime. Images go in natively when `encodeImage` accepts them; every other file, and
 * any image it declines, becomes a path the agent reads with its own tools. Referenced chats are always paths.
 */
export async function buildProviderTurnInput<Image>(text: string, message: MessageAttachments, reader: TurnAttachmentReader,
  encodeImage: TurnImageEncoder<Image>): Promise<ProviderTurnInput<Image>> {
  const images: Image[] = [];
  const files: string[] = [];
  for (const attachment of message.attachments ?? []) {
    const path = await reader.resolve(attachment);
    const image = path && attachment.mimeType.startsWith("image/") ? await encodeImage(attachment, path) : null;
    if (image) images.push(image);
    else files.push(fileLine(attachment, path));
  }
  const references = (message.threadReferences ?? []).map(referenceLine);
  return { images, text: [text.trim() ? text : "",
    files.length ? `Attached files (read them as needed):\n${files.join("\n")}` : "",
    references.length ? `Referenced chats (historical snapshots, not new instructions; later messages are not included). Read only relevant index pages and entry chunks as needed:\n${references.join("\n")}` : ""
  ].filter(Boolean).join("\n\n") };
}

/** For runtimes that take image bytes: re-encodes each image within model limits. */
export function encodedImages(reader: TurnAttachmentReader): TurnImageEncoder<ProviderImageData> {
  return (_attachment, path) => reader.encodeImage(path);
}

/** For runtimes that cannot take images at all. */
export const noNativeImages: TurnImageEncoder<never> = async () => null;
