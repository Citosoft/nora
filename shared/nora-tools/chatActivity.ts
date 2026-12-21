import { z } from "zod";

export const chatActivitySchema = z.string().trim().min(1).max(80)
  .regex(/^[\p{L}\p{M}\p{N} '’,-]+$/u, "Use a short plain phrase without links or trailing punctuation.");
