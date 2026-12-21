import type { z } from "zod";
import type {
  portableBotDefinitionSchema,
  portableWorkflowDefinitionSchema,
  portableWorkflowStageSchema
} from "@shared/org-server/libraryCodecs";
import type { BotBinding, BotScope } from "@shared/types/bots/bots.types";
import type { Connector, ConnectorSubject } from "@shared/types/connectors/connectors.types";
import type { LibraryDefinition, LibraryKind, LibraryRequirements } from "./library.types";

export type PortableBotDefinition = z.infer<typeof portableBotDefinitionSchema>;
export type PortableWorkflowStage = z.infer<typeof portableWorkflowStageSchema>;
export type PortableWorkflowDefinition = z.infer<typeof portableWorkflowDefinitionSchema>;

/** Ready-to-publish payload produced from a local bot, workflow, or app. */
export interface EncodedLibraryItem {
  kind: LibraryKind;
  name: string;
  description: string;
  requirements: LibraryRequirements;
  definition: LibraryDefinition;
}

export interface InstallPortableBotInput {
  portable: PortableBotDefinition;
  requirements: LibraryRequirements;
  binding: BotBinding;
  scope: BotScope;
  takenIds: ReadonlySet<string>;
  connectors: readonly Connector[];
  connectorSubject?: ConnectorSubject;
  /** Optional explicit connector IDs selected by the installer; overrides auto-matched gallery IDs. */
  connectorIds?: readonly string[];
}

export interface InstallPortableWorkflowInput {
  portable: PortableWorkflowDefinition;
  projectId: string;
  availableToolIds: readonly string[];
  fallbackToolId: string;
  id: string;
}

/** A potential credential match found before publishing a library definition. Never holds the secret text. */
export interface PotentialSecretMatch {
  readonly field: string;
  readonly kind: string;
}
