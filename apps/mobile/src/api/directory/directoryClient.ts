import type { z } from "zod";
import { DIRECTORY_ROUTES, deleteRuntimeResponseSchema, directoryErrorSchema, listRuntimesResponseSchema, renameRuntimeRequestSchema,
  runtimeResponseSchema } from "@shared/remote-access/directory";
import { deletePushDeviceResponseSchema, PUSH_ROUTES, pushDeviceResponseSchema, registerPushDeviceRequestSchema } from "@shared/remote-access/push";
import type { DirectoryErrorCode } from "@shared/types/remote-access/directory.types";
import type { DirectoryClient, DirectoryClientConfig } from "@/types/directoryClient.types";
import type { HttpMethod } from "@shared/types/remote-access/client/http.types";
import { normalizeBaseUrl } from "@/config/appConfig";
import { requestJson } from "@shared/remote-access/client/requestJson";

export function createDirectoryClient(config: DirectoryClientConfig): DirectoryClient {
  const baseUrl = normalizeBaseUrl(config.baseUrl);
  const call = <T>(method: HttpMethod, path: string, schema: z.ZodType<T>, body?: object): Promise<T> =>
    requestJson<T, DirectoryErrorCode>({
      service: "directory", method, url: `${baseUrl}${path}`, getToken: config.getToken, fetch: config.fetch,
      timeoutMs: config.timeoutMs, schema, errorSchema: directoryErrorSchema, ...(body === undefined ? {} : { body })
    });

  return {
    list: async () => (await call("GET", DIRECTORY_ROUTES.list, listRuntimesResponseSchema)).runtimes,
    rename: async (installationId, name) => {
      const body = renameRuntimeRequestSchema.parse({ name });
      return (await call("PATCH", DIRECTORY_ROUTES.runtime(installationId), runtimeResponseSchema, body)).runtime;
    },
    remove: async (installationId) => {
      await call("DELETE", DIRECTORY_ROUTES.runtime(installationId), deleteRuntimeResponseSchema);
    },
    registerPushDevice: async (request) =>
      (await call("POST", PUSH_ROUTES.devices, pushDeviceResponseSchema, registerPushDeviceRequestSchema.parse(request))).device,
    removePushDevice: async (deviceId) => {
      await call("DELETE", PUSH_ROUTES.device(deviceId), deletePushDeviceResponseSchema);
    }
  };
}
