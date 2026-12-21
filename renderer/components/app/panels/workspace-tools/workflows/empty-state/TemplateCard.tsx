import { Bug, Code2, Compass, FileText, Inbox, ListChecks, Palette, PenLine, Search, type LucideIcon } from "lucide-react";
import type { WorkflowTemplate, WorkflowTemplateGlyph } from "@shared/types/workflows/workflowTemplate.types";
import { MiniPipeline } from "./MiniPipeline";

const GLYPH_ICON: Record<WorkflowTemplateGlyph, LucideIcon> = {
  code: Code2, bug: Bug, palette: Palette, compass: Compass, pen: PenLine, search: Search, report: FileText, plan: ListChecks, inbox: Inbox
};

/** A built-in starting point: what it produces and the shape of its steps. */
export function TemplateCard({ template, onSelect }: { template: WorkflowTemplate; onSelect(template: WorkflowTemplate): void }) {
  const Icon = GLYPH_ICON[template.glyph];
  return <li className="min-w-0">
    <button type="button" onClick={() => onSelect(template)} aria-label={`Use the ${template.title} template`}
      className="group/card flex h-full w-full flex-col gap-2.5 rounded-xl border bg-card/60 p-3.5 text-left transition-[border-color,background-color,transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:bg-card hover:shadow-lg hover:shadow-black/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <span className="grid size-8 place-items-center rounded-lg bg-muted text-muted-foreground transition-colors duration-200 group-hover/card:bg-primary/15 group-hover/card:text-primary">
        <Icon className="size-4" aria-hidden="true" /></span>
      <span className="min-w-0 space-y-1">
        <span className="block truncate text-sm font-medium">{template.title}</span>
        <span className="line-clamp-2 block text-xs leading-relaxed text-muted-foreground [@media(max-height:760px)]:hidden">{template.summary}</span>
      </span>
      <span className="mt-auto pt-0.5"><MiniPipeline steps={template.steps} /></span>
    </button>
  </li>;
}
