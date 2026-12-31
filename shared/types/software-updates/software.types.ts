import type { z } from "zod";
import type { appSoftwareSchema, computerSoftwareReplySchema, computerSoftwareRequestSchema, providerSoftwareSchema, providerUpdateStateSchema, softwareRequestSchema, softwareSchema } from "@shared/software-updates/contracts";

export type SoftwareRequest = z.infer<typeof softwareRequestSchema>;
export type ProviderUpdateState = z.infer<typeof providerUpdateStateSchema>;
export type ProviderSoftware = z.infer<typeof providerSoftwareSchema>;
export type AppSoftware = z.infer<typeof appSoftwareSchema>;
export type Software = z.infer<typeof softwareSchema>;
export type ComputerSoftwareRequest = z.infer<typeof computerSoftwareRequestSchema>;
export type ComputerSoftwareReply = z.infer<typeof computerSoftwareReplySchema>;
