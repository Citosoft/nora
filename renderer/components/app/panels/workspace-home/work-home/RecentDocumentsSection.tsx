import { FileText } from "lucide-react";
import { useRecentDocuments } from "@/components/app/hooks/useRecentDocuments";
import { ThreadAge } from "@/components/app/panels/threads/ThreadAge";
import { WorkspaceHomeHeading } from "@/components/app/panels/workspace-home/WorkspaceHomeHeading";

/** The documents changed most recently in this workspace; each opens in the Documents tool. Hidden when there are none. */
export function RecentDocumentsSection({ projectId, now, onOpen }: { projectId: string; now: number; onOpen(path: string): void }) {
  const documents = useRecentDocuments(projectId);
  if (!documents.length) return null;
  return <section aria-labelledby="work-home-documents">
    <WorkspaceHomeHeading id="work-home-documents">Recent documents</WorkspaceHomeHeading>
    <ul className="divide-y overflow-hidden rounded-xl border bg-card/40">
      {documents.map((document) => <li key={document.path}>
        <button type="button" onClick={() => onOpen(document.path)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-accent focus-visible:bg-accent focus-visible:outline-none">
          <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-sm">{document.title}</span>
          {document.updatedAt && <ThreadAge updatedAt={document.updatedAt} now={now} className="text-xs" />}
        </button>
      </li>)}
    </ul>
  </section>;
}
