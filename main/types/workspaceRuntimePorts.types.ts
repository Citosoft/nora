import type { MainServices } from "./mainServices.types";
import type { NativeRuntime, NativeRuntimeOptions } from "./native-runtime/runtime.types";

export interface WorkspaceRuntimePortsDeps {
  services: Pick<MainServices, "snapshot" | "workspace" | "session">;
  /** Read when a thread needs it: the runtime does not exist yet while its ports are being built. */
  personalization(): NativeRuntime["personalization"];
}
export type WorkspaceRuntimePorts = Required<Pick<NativeRuntimeOptions,
  "projects" | "projectCheckouts" | "activateWorkspace" | "workerWorkspaces" | "tasks" | "terminals">>;
