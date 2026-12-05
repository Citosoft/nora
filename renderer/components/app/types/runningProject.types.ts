import type { TerminalSession } from "@shared/appTypes";

export type RunningProjectTerminalInput = Pick<
  TerminalSession,
  | "id"
  | "projectId"
  | "name"
  | "status"
  | "isBusy"
  | "command"
  | "activeCommand"
  | "detectedLocalUrl"
  | "detectedLocalPort"
>;

export interface RunningProjectProcess {
  terminalId: string;
  projectId: string;
  terminalName: string;
  label: string;
  command: string | null;
  url: string | null;
  port: number | null;
  isInteractiveShell: boolean;
}
