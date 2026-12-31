import type { z } from "zod";
import type { checkoutChangesSchema, fileContentSchema, filesRequestSchema, remoteTerminalSchema, terminalClientMessageSchema, terminalServerMessageSchema,
  terminalsRequestSchema, workbenchRequestSchema, workbenchResponseSchema } from "@shared/remote-access/workbench";

export type WorkbenchRequest = z.infer<typeof workbenchRequestSchema>;
export type WorkbenchResponse = z.infer<typeof workbenchResponseSchema>;
export type FilesRequest = z.infer<typeof filesRequestSchema>;
export type TerminalsRequest = z.infer<typeof terminalsRequestSchema>;
export type CheckoutChanges = z.infer<typeof checkoutChangesSchema>;
export type RemoteFileContent = z.infer<typeof fileContentSchema>;
export type RemoteTerminal = z.infer<typeof remoteTerminalSchema>;
export type TerminalClientMessage = z.infer<typeof terminalClientMessageSchema>;
export type TerminalServerMessage = z.infer<typeof terminalServerMessageSchema>;
export interface TerminalSize { columns: number; rows: number }
