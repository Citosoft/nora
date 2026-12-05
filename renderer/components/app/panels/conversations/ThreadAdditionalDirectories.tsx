import { useState } from "react";
import { Folder, FolderPlus, X } from "lucide-react";
import { directoryBasename, MAX_ADDITIONAL_DIRECTORIES, normalizeAdditionalDirectories } from "@shared/conversations/additionalDirectories";
import { noraSystemClient } from "@/components/app/clients/noraSystemClient";
import type { ThreadAdditionalDirectoriesProps } from "@/components/app/types/threadAdditionalDirectories.types";
import { Button } from "@/components/ui/button";

/** Unobtrusive folder chips and "+ Folder" picker for attaching extra directory roots to a thread. */
export function ThreadAdditionalDirectories({ primaryPath, directories, disabled, onChange }: ThreadAdditionalDirectoriesProps) {
  const [picking, setPicking] = useState(false);
  const atLimit = directories.length >= MAX_ADDITIONAL_DIRECTORIES;

  const pickFolder = async (): Promise<void> => {
    if (disabled || picking || atLimit) return;
    setPicking(true);
    try {
      const selected = await noraSystemClient.chooseDirectory({ title: "Add folder to thread", defaultPath: primaryPath });
      if (!selected) return;
      const next = normalizeAdditionalDirectories([...directories, selected], primaryPath);
      if (next.length !== directories.length || next.some((dir, index) => dir !== directories[index])) {
        onChange(next);
      }
    } finally {
      setPicking(false);
    }
  };

  return <>
    {directories.map((dir) => {
      const name = directoryBasename(dir);
      return <span key={dir} title={dir}
        className="inline-flex max-w-[180px] items-center gap-1 rounded-md border border-border/70 bg-muted/40 px-1.5 py-0.5 text-xs text-muted-foreground">
        <Folder className="size-3 shrink-0" aria-hidden="true" />
        <span className="truncate">{name}</span>
        <button type="button" disabled={disabled} aria-label={`Remove folder ${name}`}
          className="rounded-sm p-0.5 text-muted-foreground/80 hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
          onClick={() => onChange(directories.filter((entry) => entry !== dir))}>
          <X className="size-3" aria-hidden="true" />
        </button>
      </span>;
    })}
    {!atLimit && <Button type="button" variant="ghost" size="sm"
      className="h-6 gap-1 px-1.5 text-xs font-normal text-muted-foreground hover:text-foreground"
      disabled={disabled || picking} aria-label="Add folder to thread" tooltip="Add an additional folder to this thread"
      onClick={() => void pickFolder()}>
      <FolderPlus className="size-3.5" aria-hidden="true" />
      <span>Add folder</span>
    </Button>}
  </>;
}
