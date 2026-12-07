import { z } from "zod";

export const obsidianGatewayChannel = "nora:obsidian:gateway";

const discoveredVaultSchema = z.object({
  id: z.string(),
  name: z.string(),
  path: z.string(),
  open: z.boolean().optional(),
  exists: z.boolean()
});

export const obsidianGatewayRequestSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("discover-vaults") }),
  z.object({ kind: z.literal("pick-vault-folder") }),
  z.object({
    kind: z.literal("list-vault-structure"),
    vaultId: z.string().min(1)
  }),
  z.object({
    kind: z.literal("create-folder"),
    vaultId: z.string().min(1),
    folderPath: z.string().min(1)
  }),
  z.object({
    kind: z.literal("list-notes"),
    projectId: z.string().min(1),
    folder: z.string().optional(),
    limit: z.number().int().min(1).max(300).optional()
  }),
  z.object({
    kind: z.literal("read-note"),
    projectId: z.string().min(1),
    notePath: z.string().min(1)
  }),
  z.object({
    kind: z.literal("write-note"),
    projectId: z.string().min(1),
    notePath: z.string().min(1),
    content: z.string(),
    overwrite: z.boolean().optional()
  }),
  z.object({
    kind: z.literal("open-note"),
    vaultName: z.string().min(1),
    notePath: z.string().min(1)
  })
]);

const noteSummarySchema = z.object({
  path: z.string(),
  title: z.string(),
  folder: z.string(),
  modifiedAt: z.number(),
  sizeBytes: z.number(),
  obsidianUri: z.string()
});

const frontmatterValueSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.array(z.string())
]);

const noteDetailSchema = noteSummarySchema.extend({
  content: z.string(),
  frontmatterRaw: z.string().nullable(),
  frontmatter: z.record(z.string(), frontmatterValueSchema),
  wikilinks: z.array(z.string()),
  tags: z.array(z.string())
});

const writeResultSchema = z.object({
  vaultId: z.string(),
  vaultName: z.string(),
  path: z.string(),
  created: z.boolean(),
  obsidianUri: z.string()
});

export const obsidianGatewayReplySchema = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    vaults: z.array(discoveredVaultSchema).optional(),
    pickedVault: z.object({
      id: z.string(),
      name: z.string(),
      path: z.string()
    }).nullable().optional(),
    folders: z.array(z.string()).optional(),
    notes: z.array(z.string()).optional(),
    createdFolder: z.string().optional(),
    noteList: z.object({
      vaultId: z.string(),
      vaultName: z.string(),
      folder: z.string().nullable(),
      notes: z.array(noteSummarySchema)
    }).optional(),
    noteDetail: noteDetailSchema.optional(),
    writeResult: writeResultSchema.optional()
  }),
  z.object({
    ok: z.literal(false),
    message: z.string()
  })
]);
