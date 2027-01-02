import { presetRoleSchema } from "@shared/personalization/contracts";
import { roleSelectionLabel } from "@shared/personalization/profiles";
import type { PresetRoleId } from "@shared/types/personalization/roles.types";
import { ListRow } from "@/components/common/ListRow";
import { ListSection } from "@/components/common/ListSection";
import { OptionsMenu } from "@/components/common/OptionsMenu";

/** A server starts with the person's role, as it has no window in which to choose one. */
export function RoleRow({ role, onChange }: { role: PresetRoleId; onChange: (role: PresetRoleId) => void }) {
  const value = roleSelectionLabel({ id: role });
  return (
    <ListSection footer="Helps agents on this server fit how you work.">
      <OptionsMenu label={`Your work, ${value}`} title="Your work" options={presetRoleSchema.options.map((id) => ({ label: roleSelectionLabel({ id }), selected: id === role, onPress: () => onChange(id) }))}>
        {(open) => <ListRow title="Your work" titleLines={1} value={value} accessory="chevron" onPress={open} />}
      </OptionsMenu>
    </ListSection>
  );
}
