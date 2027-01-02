import type { z } from "zod";
import type { presetRoleSchema, roleSelectionSchema, roleSnapshotSchema, personalizationSchema } from "@shared/personalization/contracts";

export type RoleSelection = z.infer<typeof roleSelectionSchema>;
export type RoleSnapshot = z.infer<typeof roleSnapshotSchema>;
export type Personalization = z.infer<typeof personalizationSchema>;
export type PresetRoleId = z.infer<typeof presetRoleSchema>;
export type Experience = "developer" | "work";
export type RoleId = RoleSelection["id"];
export interface RoleStarter { label: string; prompt: string; }
export interface RoleProfile {
  id: RoleId;
  label: string;
  starters: readonly RoleStarter[];
  guidance: string;
}
