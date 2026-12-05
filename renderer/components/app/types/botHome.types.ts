import type { BotCapabilities } from "@shared/types/bots/bots.types";
import type { BotHomeEditableTarget, BotHomeFileName, BotHomeSnapshot } from "@shared/types/bots/home.types";
import type { BotHomeRequest } from "@shared/ipc/types/botHomeGateway.types";

/** A picked file ready for `import-knowledge`: text files go as UTF-8, PDFs as base64. */
export type BotKnowledgeUpload = Pick<Extract<BotHomeRequest, { kind: "import-knowledge" }>, "fileName" | "content" | "encoding">;
export type BotKnowledgeUploadResult = { ok: true; upload: BotKnowledgeUpload } | { ok: false; message: string };

export interface BotHomeState {
  snapshot: BotHomeSnapshot | null;
  loading: boolean;
  busy: boolean;
  error: string | null;
  refresh(): Promise<void>;
  writeFile(file: BotHomeEditableTarget, content: string): Promise<boolean>;
  deleteFile(file: BotHomeFileName): Promise<boolean>;
  saveSkill(skillId: string, content: string): Promise<boolean>;
  deleteSkill(skillId: string): Promise<boolean>;
  readDailyLog(date: string): Promise<string | null>;
  importKnowledge(upload: BotKnowledgeUpload): Promise<boolean>;
  /** Extracted text of a knowledge file, or null when it could not be read. */
  readKnowledge(fileName: string): Promise<string | null>;
  deleteKnowledge(fileName: string): Promise<boolean>;
  openFolder(target?: "local" | "shared"): Promise<void>;
}

export interface BotHomeFilesSectionProps {
  botId: string;
  workspaceId: string | null;
  disabled?: boolean;
  compact?: boolean;
  /** `split` uses a left file list + right editor (best for wide modals); `stacked` uses compact pills (best for side panels). */
  layout?: "stacked" | "split";
  /** Called after `SOUL.md` is saved so parent editors can keep their local instructions draft in sync. */
  onSoulSaved?(content: string): void;
}

export interface BotSkillsSectionProps {
  botId: string;
  workspaceId: string | null;
  disabled?: boolean;
}

export interface BotCapabilitiesFieldsProps {
  capabilities: BotCapabilities;
  disabled: boolean;
  onChange(capabilities: BotCapabilities): void;
}

export interface BotKnowledgeSectionProps {
  home: BotHomeState;
  disabled: boolean;
  compact?: boolean;
}
