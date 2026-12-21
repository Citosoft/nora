import type { z } from "zod";
import type {
  libraryDefinitionSchema,
  libraryItemSchema,
  libraryKindSchema,
  libraryRequirementsSchema,
  libraryVersionBodyResponseSchema,
  libraryVersionSchema,
  publishLibraryItemRequestSchema
} from "@shared/org-server/library";

export type LibraryKind = z.infer<typeof libraryKindSchema>;
export type LibraryRequirements = z.infer<typeof libraryRequirementsSchema>;
export type LibraryDefinition = z.infer<typeof libraryDefinitionSchema>;
export type PublishLibraryItemRequest = z.infer<typeof publishLibraryItemRequestSchema>;
export type LibraryItem = z.infer<typeof libraryItemSchema>;
export type LibraryVersion = z.infer<typeof libraryVersionSchema>;
export type LibraryVersionBody = z.infer<typeof libraryVersionBodyResponseSchema>;
