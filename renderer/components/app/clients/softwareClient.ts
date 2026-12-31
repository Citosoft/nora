import type { SoftwareBridge } from "@shared/ipc/types/softwareGateway.types";

export const softwareClient: SoftwareBridge = {
  request: (runtimeId, request) => window.nora.software.request(runtimeId, request)
};
