import type { RoutineDeliveryProps } from "@/types/routineEditor.types";
import { ListRow } from "@/components/common/ListRow";
import { ListSection } from "@/components/common/ListSection";

/** Where a routine works and where its results arrive. */
export function RoutineDelivery({ form, workspaces, onChange }: RoutineDeliveryProps) {
  return <>
    <ListSection header="Results">
      <ListRow title="In your chat" accessory={form.runIn === "chat" ? "checkmark" : "none"} onPress={() => onChange({ runIn: "chat" })} />
      <ListRow title="In a thread of its own" accessory={form.runIn === "thread" ? "checkmark" : "none"} onPress={() => onChange({ runIn: "thread" })} />
    </ListSection>
    {workspaces.length > 1 ? <ListSection header="Workspace">
      {workspaces.map(({ id, name }) => <ListRow key={id} title={name} accessory={form.workspaceId === id ? "checkmark" : "none"} onPress={() => onChange({ workspaceId: id })} />)}
    </ListSection> : null}
  </>;
}
