import type { ConnectorGalleryEntry } from "@shared/types/connectors/gallery.types";
import type { Connector } from "@shared/types/connectors/connectors.types";
import type { McpServerLogo } from "@shared/types/provider/mcp.types";
import type { BotAvatarPart } from "./botAvatar.types";
import type { BotAvatar, BotCapabilities, BotDefinition, BotScope, BotTemplate, EffectiveBot } from "@shared/types/bots/bots.types";
import type { ThreadModelDefault } from "@shared/types/personalization/threadModel.types";
import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";
import type { WorkspaceRef } from "@shared/types/conversation/contracts.types";
import type { BotGuardrailsDraft } from "./botGuardrails.types";

export interface BotEditorDraft {
  name: string;
  role: string;
  instructions: string;
  connectorIds: string[] | undefined;
  accountConnectors: string[];
  capabilities: BotCapabilities;
  /** Explicit provider permission policy id, or null to default to the provider's automatic policy. */
  permissionPolicy: string | null;
  seedBootstrap: boolean;
  model: ThreadModelDefault | null;
  /** Used automatically when the primary model is unavailable; null saves no fallback. */
  fallbackModel: ThreadModelDefault | null;
  /** Lighter model for scheduled routines and heartbeats; null runs them on the primary model. */
  routineModel: ThreadModelDefault | null;
  guardrails: BotGuardrailsDraft;
  avatar: BotAvatar;
  scope: BotScope;
}
export type BotEditorResult = { ok: true; bot: BotDefinition } | { ok: false; message: string };
/** The bot being edited and where it lives, or null for a new bot. */
export interface BotEditorTarget { bot: BotDefinition; }
export interface BotEditorDialogProps {
  target: BotEditorTarget | null;
  /** Workspace offered for workspace-scoped bots; null limits new bots to global. */
  workspace: NativeWorkspace | null;
  defaultScope: BotScope;
  takenIds: ReadonlySet<string>;
  /** Prefills a new bot; ignored when editing. */
  template?: BotTemplate | null;
  /** Lets a new bot be moved to another device; without it the bot is made on the device the editor is for. */
  device?: BotEditorDeviceChoice;
  onClose(): void;
}
/** An unfinished new bot on its way to another device, with the model its own device had suggested. */
export interface MovedBotDraft { draft: BotEditorDraft; suggestedModel: ThreadModelDefault | null; }
export interface BotEditorDeviceChoice {
  /** What was filled in before the device changed; null when the editor has just opened. */
  moved: MovedBotDraft | null;
  /** Reopens the editor on another device; null is this computer. */
  onChange(runtimeId: string | null, moved: MovedBotDraft): void;
}
export interface BotDeviceFieldProps { id: string; disabled: boolean; onChange(runtimeId: string | null): void; }
export interface BotAvatarOptionLabelProps { part: BotAvatarPart; label: string; }
export interface BotAvatarEditorProps { avatar: BotAvatar; disabled: boolean; onChange(avatar: BotAvatar): void; }
export interface BotScopeFieldsProps { scope: BotScope; workspace: NativeWorkspace | null; botId: string | null; disabled: boolean; onChange(scope: BotScope): void; }
export interface BotListProps {
  bots: readonly EffectiveBot[];
  emptyText: string;
  onEdit(bot: BotDefinition): void;
  /** Per-row hide control for bots inherited from a lower layer in a workspace. */
  hide?: { hiddenIds: ReadonlySet<string>; onToggle(botId: string, hidden: boolean): void };
}

export interface BotConnectorFieldsProps {
  recommendations: readonly ConnectorGalleryEntry[];
  connectorIds: readonly string[] | undefined;
  connectors: readonly Connector[] | null;
  error: string | null;
  disabled: boolean;
  workspaceId: string | null;
  botId: string | null;
  onChange(ids: string[] | undefined): void;
}

export interface BotConnectorPickerProps extends Omit<BotConnectorFieldsProps, "connectorIds" | "onChange"> {
  connectorIds: readonly string[];
  onChange(ids: string[]): void;
}

export interface BotRoutinePresetsProps {
  template: BotTemplate;
  selectedIds: readonly string[];
  workspaces: readonly NativeWorkspace[];
  workspaceId: string;
  workspaceLocked: boolean;
  timezone: string;
  disabled: boolean;
  onSelect(ids: string[]): void;
  onWorkspace(id: string): void;
}

/** One connector the bot's runtime account offers; `connected` is false for ones the user never connected, which cannot be used. */
export interface BotAccountConnectorChoice { name: string; connected: boolean; logo?: McpServerLogo; }
/** The bot's runtime account connectors, or why there are none to choose from. */
export type BotAccountConnectorsState =
  | { status: "loading" }
  | { status: "unsupported" }
  | { status: "unavailable"; message: string }
  | { status: "loaded"; connectors: readonly BotAccountConnectorChoice[]; notice?: string };
export interface BotAccountConnectorFieldsProps {
  selected: readonly string[];
  state: BotAccountConnectorsState;
  disabled: boolean;
  onChange(names: string[]): void;
}

/** The optional fallback and routine model tiers beside a bot's primary model. */
export interface BotModelTiersFieldsProps {
  workspace: WorkspaceRef;
  fallbackModel: ThreadModelDefault | null;
  routineModel: ThreadModelDefault | null;
  disabled: boolean;
  onChange(patch: Pick<BotEditorDraft, "fallbackModel"> | Pick<BotEditorDraft, "routineModel">): void;
}

export type BotPermissionPolicyFieldProps = {
  workspace: WorkspaceRef;
  value: string | null;
  disabled: boolean;
  onChange(permissionPolicy: string | null): void;
} & (
  | { target: "bot"; model: ThreadModelDefault | null; access: BotCapabilities["defaultAccess"] }
  | { target: "nora"; provider: NativeProvider }
);
