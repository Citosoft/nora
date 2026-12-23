import type { z } from "zod";
import type { webAdminConfigSchema } from "@shared/org-server/webAdmin";

export type WebAdminConfig = z.infer<typeof webAdminConfigSchema>;
