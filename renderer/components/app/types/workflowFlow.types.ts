import type { LucideIcon } from "lucide-react";
import type { WorkflowTemplate } from "@shared/types/workflows/workflowTemplate.types";
import type { WorkflowTemplateGroups } from "@shared/workflows/templates/catalog";

export type FlowNodeKind = "trigger" | "agent" | "review" | "approval" | "action";
/** done = finished earlier in the loop, active = running now, idle = not reached yet. */
export type FlowNodeState = "idle" | "active" | "done";

export interface FlowNodeSpec {
  id: string;
  kind: FlowNodeKind;
  /** Small label above the title, naming the kind of step. */
  kicker: string;
  title: string;
  /** What the step does, shown while it is idle or done. */
  caption: string;
  /** Shown instead of the caption while the step runs. */
  activeCaption: string;
  icon: LucideIcon;
}

export interface FlowPoint { x: number; y: number }
export interface FlowBox extends FlowPoint { width: number; height: number }

export interface FlowConnectorGeometry {
  id: string;
  path: string;
}

export interface TemplateRowProps {
  groups: WorkflowTemplateGroups;
  /** Label of the role the recommendations are for; null when none is chosen. */
  roleLabel: string | null;
  onSelect(template: WorkflowTemplate): void;
}

export interface WorkflowEmptyStateProps extends TemplateRowProps {
  workspaceName: string;
  onCreate(): void;
}
