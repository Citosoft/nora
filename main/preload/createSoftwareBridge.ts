import type { SoftwareBridge } from "@shared/ipc/types/softwareGateway.types";
import { computerSoftwareReplySchema, softwareChannel } from "@shared/software-updates/contracts";
import { invokeIpc } from "./invokeIpc";

export function createSoftwareBridge(): SoftwareBridge {
  return {
    async request(runtimeId, request) {
      const reply = computerSoftwareReplySchema.safeParse(await invokeIpc(softwareChannel, { runtimeId, request }));
      if (!reply.success) throw new Error("Nora returned an incompatible response about updates");
      if (!reply.data.ok) throw new Error(reply.data.message);
      return reply.data.software;
    }
  };
}
