import { FileText, Sparkles } from "lucide-react";
import { WorkspaceHomeHeading } from "@/components/app/panels/workspace-home/WorkspaceHomeHeading";
import type { TaskHubSpecsCardProps } from "@/components/app/types/tasks/hub.types";

/** Right-rail list of workspace specs that can seed AI task generation in one click. */
export function TaskHubSpecsCard({ specs, onGenerateFromSpec }: TaskHubSpecsCardProps) {
  if (!specs.length) return null;

  const visible = specs.slice(0, 4);

  return (
    <section aria-labelledby="tasks-hub-specs">
      <WorkspaceHomeHeading id="tasks-hub-specs" count={specs.length}>
        Plan from specs
      </WorkspaceHomeHeading>
      <ul className="-mx-2">
        {visible.map((spec) => (
          <li key={spec.path}>
            <button
              type="button"
              onClick={() => onGenerateFromSpec(spec.path)}
              title={`Generate tasks from ${spec.title}`}
              className="group flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <FileText className="size-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate font-medium text-foreground/90">{spec.title}</span>
              <Sparkles className="size-3 shrink-0 text-muted-foreground/70 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
