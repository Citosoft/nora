import type { TurnAttachmentReader } from "@main/types/execution/turnInput.types";

/** For adapters under test that never receive attachments: every file reads as unavailable. */
export const noAttachments: TurnAttachmentReader = { resolve: async () => null, encodeImage: async () => null };
