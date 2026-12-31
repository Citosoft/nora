import type { z } from "zod";
import type { cloneStateSchema, folderListingSchema, workspacesRequestSchema, workspacesResponseSchema } from "@shared/remote-access/workspaces";

export type WorkspacesRequest = z.infer<typeof workspacesRequestSchema>;
export type WorkspacesResponse = z.infer<typeof workspacesResponseSchema>;
export type FolderListing = z.infer<typeof folderListingSchema>;
export type CloneState = z.infer<typeof cloneStateSchema>;
