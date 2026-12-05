import type { z } from "zod";
import type { botGuardrailsSchema, botQuietHoursSchema, QUIET_HOURS_POLICIES } from "@shared/bots/guardrails";

export type QuietHoursPolicy = (typeof QUIET_HOURS_POLICIES)[number];
export type BotQuietHours = z.infer<typeof botQuietHoursSchema>;
export type BotGuardrails = z.infer<typeof botGuardrailsSchema>;
