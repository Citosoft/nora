import { buildFileEditorBreadcrumbs } from "@/components/app/logic/fileEditorPath";
import { FloatingPanelToolbar } from "@/components/app/shared/FloatingPanelToolbar";
import type { FileEditorFloatingToolbarProps } from "@/components/app/types/fileEditor.types";
import { Fragment } from "react";

/**
 * The file's path and view switches, floating in the viewer's top-right corner, inset past the vertical scrollbar.
 * Its vertical offset lives in `.file-viewer-toolbar` (styles.css) so it can step below sticky table headings and
 * Monaco's find box; each view pads its top so the first lines start clear of it.
 */
export function FileEditorFloatingToolbar({ pathName, isDirty, clearance, children }: FileEditorFloatingToolbarProps) {
  const segments = buildFileEditorBreadcrumbs(pathName);
  const leaf = segments.at(-1) ?? pathName;
  const directory = segments.slice(0, -1).join("/");
  return (
    <FloatingPanelToolbar ariaLabel="File view" positionClassName="file-viewer-toolbar" dataClearance={clearance}>
      <div className="flex min-w-0 items-center px-2 py-1 text-xs" title={pathName}>
        {directory ? <span className="min-w-0 max-w-[20rem] truncate text-muted-foreground">{directory}/</span> : null}
        <span className="max-w-[16rem] shrink-0 truncate font-medium">{leaf}</span>
        {isDirty ? <span className="ml-1 shrink-0 text-primary" aria-label="Unsaved changes">•</span> : null}
      </div>
      {children ? <Fragment><span className="h-4 w-px shrink-0 bg-border/70" aria-hidden />{children}</Fragment> : null}
    </FloatingPanelToolbar>
  );
}
