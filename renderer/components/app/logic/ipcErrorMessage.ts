/** Electron prefixes errors thrown by IPC handlers with the channel name; users only need the cause. */
const IPC_ERROR_PREFIX = /^Error invoking remote method '[^']+':\s*(Error:\s*)?/i;

/** The user-facing message for a failed call, or `fallback` when the failure carries none. */
export function readIpcErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message.replace(IPC_ERROR_PREFIX, "") : fallback;
}
