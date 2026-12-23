import type { z } from "zod";
import type { activityCategorySchema, activityEventSchema, activityFilterSchema, activityPayloadSchema, listActivityResponseSchema } from "@shared/org-server/activity";
import type { orgServerEventSchema } from "@shared/org-server/events";
import type { orgServerErrorCodeSchema } from "@shared/org-server/errors";

export type ActivityPayload = z.infer<typeof activityPayloadSchema>;
export type ActivityEvent = z.infer<typeof activityEventSchema>;
export type ListActivityResponse = z.infer<typeof listActivityResponseSchema>;
export type OrgServerEvent = z.infer<typeof orgServerEventSchema>;
export type OrgServerErrorCode = z.infer<typeof orgServerErrorCodeSchema>;
export type ActivityCategory = z.infer<typeof activityCategorySchema>;
export type ActivityFilter = z.infer<typeof activityFilterSchema>;

/** An event in words, for a feed. */
export interface PresentedActivityEvent {
  seq: number;
  at: string;
  category: ActivityCategory;
  summary: string;
  detail: string | null;
}
