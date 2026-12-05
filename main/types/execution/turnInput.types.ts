import type { ComposerAttachment } from "@shared/types/agentInput.types";

/** Base64 image bytes a runtime can put straight into the model's input; always re-encoded as WebP. */
export interface ProviderImageData {
  mimeType: "image/webp";
  data: string;
}

/** Reads message attachments for provider input, refusing any file outside Nora's attachment storage. */
export interface TurnAttachmentReader {
  /** The real path of an app-owned attachment, or null when it is missing or not Nora's. */
  resolve(attachment: ComposerAttachment): Promise<string | null>;
  /** The image re-encoded within model input limits, or null when it cannot be decoded. */
  encodeImage(path: string): Promise<ProviderImageData | null>;
}

/** How one runtime takes an image natively; null sends it as a file reference in the text instead. */
export type TurnImageEncoder<Image> = (attachment: ComposerAttachment, path: string) => Promise<Image | null>;

/** A user message shaped for one runtime: the text it reads plus the images it takes natively. */
export interface ProviderTurnInput<Image> {
  text: string;
  images: Image[];
}
