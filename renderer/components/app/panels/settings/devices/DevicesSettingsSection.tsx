import { useRemoteAccess } from "@/components/app/hooks/useRemoteAccess";
import type { DevicesSettingsSectionProps } from "@/components/app/types/remoteAccess.types";
import { ComputersCard } from "./ComputersCard";
import { ConnectedDevicesCard } from "./ConnectedDevicesCard";
import { MountedFoldersCard } from "./MountedFoldersCard";
import { PlanCard } from "./PlanCard";

/** Where agents can work, what can reach this computer, and what the plan covers. */
export function DevicesSettingsSection({ onOpenRelaySettings, onOpenUpdates }: DevicesSettingsSectionProps) {
  const controls = useRemoteAccess();
  return <div className="max-w-4xl space-y-6">
    <ComputersCard controls={controls} onOpenRelaySettings={onOpenRelaySettings} onOpenUpdates={onOpenUpdates} />
    <ConnectedDevicesCard controls={controls} />
    <PlanCard />
    <MountedFoldersCard />
  </div>;
}
