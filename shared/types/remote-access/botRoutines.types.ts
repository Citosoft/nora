import type { z } from "zod";
import type { computerRoutinesRequestSchema, computerRoutinesResponseSchema } from "@shared/remote-access/botRoutines";

export type ComputerRoutinesRequest = z.infer<typeof computerRoutinesRequestSchema>;
export type ComputerRoutinesResponse = z.infer<typeof computerRoutinesResponseSchema>;
