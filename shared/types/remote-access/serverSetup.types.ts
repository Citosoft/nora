import type { z } from "zod";
import type { redeemServerSetupRequestSchema, reportServerSetupRequestSchema, serverSetupReportSchema, serverSetupStateSchema, serverSetupStepSchema,
  startServerSetupResponseSchema } from "@shared/remote-access/serverSetup";

export type ServerSetupStep = z.infer<typeof serverSetupStepSchema>;
export type ServerSetupState = z.infer<typeof serverSetupStateSchema>;
export type ServerSetupReport = z.infer<typeof serverSetupReportSchema>;
export type StartedServerSetup = z.infer<typeof startServerSetupResponseSchema>;
export type RedeemServerSetupRequest = z.infer<typeof redeemServerSetupRequestSchema>;
export type ReportServerSetupRequest = z.infer<typeof reportServerSetupRequestSchema>;
