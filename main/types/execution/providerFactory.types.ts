import type { NoraRunContextResolver } from "@main/types/nora-tools/noraTools.types";
import type { ThreadPreferences } from "@shared/types/personalization/threads.types";
import type { TurnAttachmentReader } from "./turnInput.types";

export interface ProviderFactoryDependencies {
  now(): string;
  preferences?: () => ThreadPreferences;
  toolOutputDirectory: string;
  /** Reads files attached to user messages so each runtime can take them in its own input format. */
  attachments: TurnAttachmentReader;
  /** Nora's per-run additions for conversations: its tool server and run guidance. */
  runContext?: NoraRunContextResolver;
}
