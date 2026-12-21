import { useState } from "react";
import { ArrowRight } from "lucide-react";
import type { TemplateRowProps } from "@/components/app/types/workflowFlow.types";
import { Button } from "@/components/ui/button";
import { TemplateCard } from "./TemplateCard";
import { TemplateDialog } from "./TemplateDialog";

const VISIBLE = 4;

/** The first few templates for the user's role, with the whole catalog one click away. */
export function TemplateRow({ groups, roleLabel, onSelect }: TemplateRowProps) {
  const [browsing, setBrowsing] = useState(false);
  const all = [...groups.recommended, ...groups.others];
  return <section aria-labelledby="workflows-templates" className="space-y-3">
    <div className="flex items-end justify-between gap-4">
      <div>
        <h2 id="workflows-templates" className="text-sm font-medium">Start from a template</h2>
        {roleLabel && <p className="text-xs text-muted-foreground">Picked for {roleLabel}. Open one to adjust it before you save.</p>}
      </div>
      <Button type="button" variant="ghost" size="sm" className="gap-1 text-muted-foreground" onClick={() => setBrowsing(true)}>
        All templates<ArrowRight className="size-3.5" aria-hidden="true" /></Button>
    </div>
    <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">{all.slice(0, VISIBLE).map((template) => <TemplateCard key={template.id} template={template} onSelect={onSelect} />)}</ul>
    <TemplateDialog open={browsing} templates={all} onOpenChange={setBrowsing} onSelect={onSelect} />
  </section>;
}
