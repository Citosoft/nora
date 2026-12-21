import { roleSelectionLabel } from "@shared/personalization/profiles";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { WorkRoleDialog } from "@/components/app/panels/personalization/WorkRoleDialog";
import { SettingRow } from "@/components/app/panels/settings/settingsUi";
import { Button } from "@/components/ui/button";

export function WorkRoleSetting() {
  const role = useNativeRuntimePorts().boot.personalization.defaultRole;
  return <SettingRow title="Work role" description="Choose the tools, suggested tasks and guidance Nora uses for your work."
    control={<WorkRoleDialog>
      <Button type="button" variant="outline" size="sm">{role ? roleSelectionLabel(role) : "Choose role"}</Button>
    </WorkRoleDialog>} />;
}
