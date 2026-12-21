import type { RoleId } from "@shared/types/personalization/roles.types";

/** A built-in step. Agent steps get the user's first available agent when the template is opened. */
export interface WorkflowTemplateStep {
  kind: "writer" | "reviewer" | "approval";
  name: string;
  instructions: string;
}

/** Glyph the gallery shows for a template; the renderer maps each name to an icon. */
export type WorkflowTemplateGlyph = "code" | "bug" | "palette" | "compass" | "pen" | "search" | "report" | "plan" | "inbox";

export interface WorkflowTemplate {
  id: string;
  title: string;
  /** One line that says what the workflow produces. */
  summary: string;
  glyph: WorkflowTemplateGlyph;
  /** Tells the person what to type as the goal when they run it, ideally with an example. */
  goalHint: string;
  /** Roles this template is recommended for, most relevant first. */
  roles: readonly RoleId[];
  steps: readonly WorkflowTemplateStep[];
}
