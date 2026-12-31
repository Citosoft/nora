import type { z } from "zod";
import type { threadHostSchema } from "@shared/remote-access/threadHost";

export type ThreadHost = z.infer<typeof threadHostSchema>;
