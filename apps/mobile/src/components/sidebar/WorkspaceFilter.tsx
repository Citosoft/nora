import { useState } from "react";
import type { WorkspaceFilterProps } from "@/types/sidebar.types";
import { ActionSheet } from "@/components/common/ActionSheet";
import { HeadingAction } from "@/components/common/HeadingAction";

const allWorkspacesLabel = "All workspaces";

/** Names the workspace whose chats are listed; tapping it picks another. */
export function WorkspaceFilter({ workspaces, selectedId, onSelect }: WorkspaceFilterProps) {
  const [open, setOpen] = useState(false);
  const selected = workspaces.find((workspace) => workspace.id === selectedId) ?? null;
  const label = selected?.name ?? allWorkspacesLabel;
  return (
    <>
      <HeadingAction label={label} icon="chevron-down" accessibilityLabel={`Showing chats from ${label}. Change workspace`} onPress={() => setOpen(true)} />
      <ActionSheet visible={open} title="Show chats from" onClose={() => setOpen(false)}
        options={[
          { label: allWorkspacesLabel, selected: selected === null, onPress: () => onSelect(null) },
          ...workspaces.map((workspace) => ({ label: workspace.name, selected: workspace.id === selected?.id, onPress: () => onSelect(workspace.id) }))
        ]} />
    </>
  );
}
