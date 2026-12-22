import type { z } from "zod";
import type { botNotificationsResponseSchema, botRoutineActionRequestSchema, remoteRoutineSchema } from "@shared/remote-access/botProfile";

export type RemoteRoutine = z.infer<typeof remoteRoutineSchema>;
export type BotRoutineActionRequest = z.infer<typeof botRoutineActionRequestSchema>;
export type BotNotifications = z.infer<typeof botNotificationsResponseSchema>;
