import type { IpcMain, IpcMainInvokeEvent } from "electron";
import type { BrowserControlService } from "@main/types/browser/browserCdp.types";
import type { ComputerUseService } from "./driver.types";

export interface ComputerUseIpcDeps {
  ipc: Pick<IpcMain, "handle" | "removeHandler">;
  isAllowedSender: (event: IpcMainInvokeEvent) => boolean;
  service: ComputerUseService;
  browser?: Pick<BrowserControlService, "resolvePause">;
}
