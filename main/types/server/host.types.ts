import type { ControlHandlers } from "./control.types";

export interface ServerHostOptions {
  /** This server's Nora root; never shared with a desktop install. */
  directory: string;
  version: string;
}
export interface ServerHost {
  handlers: ControlHandlers;
  /** Connects to the owner's devices. Separate from opening, so commands work before the network does. */
  start(): Promise<void>;
  shutdown(): Promise<void>;
}
