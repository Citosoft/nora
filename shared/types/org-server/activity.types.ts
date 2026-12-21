import type { z } from "zod";
import type { activityEventSchema, activityPayloadSchema, listActivityResponseSchema } from "@shared/org-server/activity";
import type { orgServerEventSchema } from "@shared/org-server/events";
import type { orgServerErrorCodeSchema } from "@shared/org-server/errors";

export type ActivityPayload = z.infer<typeof activityPayloadSchema>;
export type ActivityEvent = z.infer<typeof activityEventSchema>;
export type ListActivityResponse = z.infer<typeof listActivityResponseSchema>;
export type OrgServerEvent = z.infer<typeof orgServerEventSchema>;
export type OrgServerErrorCode = z.infer<typeof orgServerErrorCodeSchema>;
