import type { z } from "zod";
import type { AiSettings } from "@shared/appTypes";
import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";
import type { ConversationInvocation } from "@main/types/execution/gateway.types";
import type { ConnectorToolAccess, ConnectorToolCallResult } from "@main/types/connectors/connectors.types";
import type { ForgeCredentials } from "@shared/types/integrations.types";
import type { ExternalSignalKind, FocusInput, HomeFocus, HomeFocusCommand, UnreadRepository } from "@shared/types/focus/home.types";
import type { SecretCodec } from "@main/types/secretEncryption.types";
import type { TextGenerators } from "@main/types/ai/textGeneration.types";
import type { decisionSchema, ledgerSchema } from "@main/focus/ledger";

export type MailTool = (tool: string, args: Record<string, string | number>) => Promise<ConnectorToolCallResult>;
export interface MailCandidate {
  key: string;
  title: string;
  sender: string;
  receivedAt: string;
  account: string;
  url: string | null;
  read(): Promise<{ excerpt: string; previewOnly: boolean }>;
}
export interface ExternalCandidate {
  key: string;
  external: {
    category: ExternalSignalKind;
    title: string;
    source: string;
    detail: string;
    at: string;
    url: string | null;
    workspaceId?: string;
  };
}
export interface ExtraSignals {
  candidates: ExternalCandidate[];
  unreadRepositories: UnreadRepository[];
}
export type FocusCandidate = MailCandidate | ExternalCandidate | { key: string; item: FocusInput };
export interface MailSearch {
  status: "ready" | NonNullable<HomeFocus["mail"]>;
  messages: MailCandidate[];
}
export type FocusDecision = z.infer<typeof decisionSchema>;
export type FocusLedger = z.infer<typeof ledgerSchema>;
export interface TriageDeps {
  settings(): AiSettings;
  file: string;
  codec: SecretCodec;
  now?: () => number;
  sources?: TextGenerators;
}
export type FocusWorkspace = Pick<NativeWorkspace, "id" | "name" | "kind"> & { path?: string };
export interface HomeTriage {
  mailSources(): AiSettings["homeMailSources"];
  enabled(): boolean;
  settingsChanged(): void;
  evaluate(messages: FocusCandidate[], workspaces?: readonly FocusWorkspace[]): Promise<HomeFocus>;
  command(cmd: HomeFocusCommand): Promise<void>;
}
export interface HomeFocusDeps {
  connectors: ConnectorToolAccess;
  workspaces(): readonly FocusWorkspace[];
  triage: HomeTriage;
  extraSources?: (credentials: ForgeCredentials) => Promise<ExtraSignals>;
}
export interface HomeFocusIpcDeps extends HomeFocusDeps {
  ipc: { handle(channel: string, handler: (event: ConversationInvocation, input: unknown) => Promise<unknown>): void; removeHandler(channel: string): void };
  isAllowedSender(event: ConversationInvocation): boolean;
}
