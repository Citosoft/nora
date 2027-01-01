import type { WorkspaceFilterProps } from "@/types/sidebar.types";
import { HeadingAction } from "@/components/common/HeadingAction";
import { OptionsMenu } from "@/components/common/OptionsMenu";

const allWorkspacesLabel = "All workspaces";

/** Names the workspace whose chats are listed; tapping it picks another. */
export function WorkspaceFilter({ workspaces, selectedId, onSelect }: WorkspaceFilterProps) {
  const selected = workspaces.find((workspace) => workspace.id === selectedId) ?? null;
  const label = selected?.name ?? allWorkspacesLabel;
  const spoken = `Showing chats from ${label}. Change workspace`;
  return (
    <OptionsMenu label={spoken} title="Show chats from"
      options={[
        { label: allWorkspacesLabel, selected: selected === null, onPress: () => onSelect(null) },
        ...workspaces.map((workspace) => ({ label: workspace.name, selected: workspace.id === selected?.id, onPress: () => onSelect(workspace.id) }))
      ]}>
      {(open) => <HeadingAction label={label} icon="chevron-down" accessibilityLabel={spoken} onPress={open} />}
    </OptionsMenu>
  );
}
