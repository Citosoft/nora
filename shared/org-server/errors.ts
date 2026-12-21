import { z } from "zod";

export const ORG_SERVER_ERROR_CODES = [
  "unauthenticated",
  "forbidden",
  "not-found",
  "invalid",
  "conflict",
  "quota",
  "rate-limited",
  "internal"
] as const;
export const orgServerErrorCodeSchema = z.enum(ORG_SERVER_ERROR_CODES);
export const orgServerErrorSchema = z.object({
  error: z.object({ code: orgServerErrorCodeSchema, message: z.string().max(500) }).strict()
}).strict();
