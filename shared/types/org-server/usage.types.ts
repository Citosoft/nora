import type { z } from "zod";
import type {
  ingestUsageRequestSchema,
  ingestUsageResponseSchema,
  usageCategorySchema,
  usageRecordSchema,
  usageSummaryQuerySchema,
  usageSummarySchema,
  usageToolCategorySchema,
  usageToolSchema
} from "@shared/org-server/usage";

export type UsageCategory = z.infer<typeof usageCategorySchema>;
export type UsageToolCategory = z.infer<typeof usageToolCategorySchema>;
export type UsageTool = z.infer<typeof usageToolSchema>;
export type UsageRecord = z.infer<typeof usageRecordSchema>;
export type IngestUsageRequest = z.infer<typeof ingestUsageRequestSchema>;
export type IngestUsageResponse = z.infer<typeof ingestUsageResponseSchema>;
export type UsageSummaryQuery = z.infer<typeof usageSummaryQuerySchema>;
export type UsageSummary = z.infer<typeof usageSummarySchema>;
