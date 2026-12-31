import os from "node:os";
import path from "node:path";

/** Apart from `~/.nora`, so a server can run on a machine that also has the desktop app. */
export const defaultServerDirectory = (): string => path.join(os.homedir(), ".nora-server");
export const controlSocketPath = (directory: string): string => path.join(directory, "server.sock");
export const keyFilePath = (directory: string): string => path.join(directory, "secret.key");
export const executionDatabasePath = (stateDirectory: string): string => path.join(stateDirectory, "execution.sqlite");
