import { Dialog, DialogBody, DialogContent } from "@/components/ui/dialog";
import type { WorkflowTemplate } from "@shared/types/workflows/workflowTemplate.types";
import { TemplateCard } from "./TemplateCard";

interface TemplateDialogProps {
  open: boolean;
  /** Every template, recommended ones first. */
  templates: readonly WorkflowTemplate[];
  onOpenChange(open: boolean): void;
  onSelect(template: WorkflowTemplate): void;
}

export function TemplateDialog({ open, templates, onOpenChange, onSelect }: TemplateDialogProps) {
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="w-[min(60rem,calc(100vw-2rem))]" headerTitle="All templates" onClose={() => onOpenChange(false)}>
      <DialogBody><ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{templates.map((template) =>
        <TemplateCard key={template.id} template={template} onSelect={(chosen) => { onOpenChange(false); onSelect(chosen); }} />)}</ul></DialogBody>
    </DialogContent>
  </Dialog>;
}
