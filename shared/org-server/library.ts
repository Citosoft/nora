import { z } from "zod";
import { ORG_LIMITS } from "./constants";
import { roleAllows } from "./roles";
import { noraUserIdSchema } from "./serverTokens";
import type { LibraryItem } from "@shared/types/org-server/library.types";
import type { OrgMember } from "@shared/types/org-server/organizations.types";

/**
 * The org library: definitions members publish for teammates. An installed item runs with the installer's own
 * connections, so a definition carries connector requirements (gallery IDs) but never credentials, tokens, provider
 * instance IDs or local paths. The server stores definitions as opaque JSON; the desktop validates each kind against
 * its own schema when installing.
 */
export const libraryItemIdSchema = z.string().regex(/^lib_[A-Za-z0-9_-]{16,40}$/, "Invalid library item ID");
export const LIBRARY_KINDS = ["bot", "workflow", "app"] as const;
export const libraryKindSchema = z.enum(LIBRARY_KINDS);

const timestampSchema = z.string().datetime();
const versionNumberSchema = z.number().int().positive();

export const libraryRequirementsSchema = z.object({
  /** Connector gallery IDs the item needs; the installer is asked to connect any they are missing. */
  connectors: z.array(z.string().min(1).max(80)).max(50)
}).strict();

export const libraryDefinitionSchema = z.record(z.string(), z.json());

export const publishLibraryItemRequestSchema = z.object({
  /** Present to publish a new version of an existing item; absent to create one. */
  itemId: libraryItemIdSchema.optional(),
  kind: libraryKindSchema,
  name: z.string().trim().min(1).max(ORG_LIMITS.libraryNameMaxLength),
  description: z.string().trim().max(ORG_LIMITS.libraryDescriptionMaxLength).default(""),
  requirements: libraryRequirementsSchema,
  definition: libraryDefinitionSchema
}).strict();

export const libraryItemSchema = z.object({
  id: libraryItemIdSchema,
  kind: libraryKindSchema,
  name: z.string().min(1).max(ORG_LIMITS.libraryNameMaxLength),
  description: z.string().max(ORG_LIMITS.libraryDescriptionMaxLength),
  publisherId: noraUserIdSchema,
  latestVersion: versionNumberSchema,
  requirements: libraryRequirementsSchema,
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
  /** The calling member's installed version, or null. */
  installedVersion: versionNumberSchema.nullable(),
  installCount: z.number().int().nonnegative()
}).strict();

export const libraryVersionSchema = z.object({
  itemId: libraryItemIdSchema,
  version: versionNumberSchema,
  /** sha256 hex of the canonical definition JSON. */
  contentHash: z.string().regex(/^[a-f0-9]{64}$/),
  publishedBy: noraUserIdSchema,
  publishedAt: timestampSchema
}).strict();

export const listLibraryResponseSchema = z.object({ items: z.array(libraryItemSchema).max(ORG_LIMITS.libraryItemsPerOrg) }).strict();
export const libraryItemResponseSchema = z.object({ item: libraryItemSchema, versions: z.array(libraryVersionSchema) }).strict();
export const publishLibraryItemResponseSchema = z.object({ item: libraryItemSchema, version: libraryVersionSchema }).strict();
export const libraryVersionBodyResponseSchema = z.object({
  item: libraryItemSchema,
  version: libraryVersionSchema,
  definition: libraryDefinitionSchema
}).strict();
export const recordInstallRequestSchema = z.object({ version: versionNumberSchema }).strict();
export const recordInstallResponseSchema = z.object({ item: libraryItemSchema }).strict();
export const removeLibraryItemResponseSchema = z.object({ removed: z.literal(true), itemId: libraryItemIdSchema }).strict();

/** Publishers update and remove their own items; owners and admins can do so for anyone’s. */
export function canManageLibraryItem(member: Pick<OrgMember, "userId" | "role">, item: Pick<LibraryItem, "publisherId">): boolean {
  return item.publisherId === member.userId || roleAllows(member.role, "library.moderate");
}
