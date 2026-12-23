import type { z } from "zod";
import type {
  externalSignalKindSchema,
  focusBucketSchema,
  focusInputSchema,
  homeFocusCommandSchema,
  homeFocusSchema,
  homeRequestSchema,
  unreadRepositorySchema
} from "@shared/focus/home";
import type { triageLimitsSchema } from "@shared/focus/limits";

export type TriageLimits = z.infer<typeof triageLimitsSchema>;
export type ReviewPause = Pick<Extract<HomeFocus, { status: "limited" }>, "reason" | "nextReviewAt">;
export type FocusBucket = z.infer<typeof focusBucketSchema>;
export type ExternalSignalKind = z.infer<typeof externalSignalKindSchema>;
export type FocusInput = z.infer<typeof focusInputSchema>;
export type HomeFocusRequest = z.infer<typeof homeRequestSchema>;
export type UnreadRepository = z.infer<typeof unreadRepositorySchema>;
export type HomeFocus = z.infer<typeof homeFocusSchema>;
export type HomeFocusCommand = z.infer<typeof homeFocusCommandSchema>;
export interface HomeFocusBridge {
  read(request: HomeFocusRequest): Promise<HomeFocus>;
  command(cmd: HomeFocusCommand): Promise<void>;
}
