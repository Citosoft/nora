import { RefreshCw } from "lucide-react";
import { THIS_COMPUTER, UPDATES_SETTING } from "@/components/app/constants/updateSettings";
import { useNow } from "@/components/app/hooks/useNow";
import { useRemoteAccess } from "@/components/app/hooks/useRemoteAccess";
import { useComputerUpdates, useSoftwareUpdatesStore } from "@/components/app/hooks/useSoftwareUpdates";
import { describeUpdates, summarizeUpdates } from "@/components/app/logic/software-updates/computers";
import { oldestCheck } from "@/components/app/logic/software-updates/status";
import { relative } from "@/components/app/logic/apps/formatValue";
import { Button } from "@/components/ui/button";
import { SettingsCard, SettingsCardRow } from "../settingsUi";
import { ComputerUpdatesCard } from "./ComputerUpdatesCard";

const MINUTE_MS = 60_000;

/** What Nora and the providers are at on every device, and bringing them up to date together or one by one. */
export function UpdatesSettingsSection() {
  const store = useSoftwareUpdatesStore();
  const { view } = useRemoteAccess();
  const computers = useComputerUpdates(view?.runtime?.name ?? THIS_COMPUTER);
  const summary = summarizeUpdates(computers);
  const { ready, available, loading } = summary;
  const now = useNow(MINUTE_MS);
  const checked = oldestCheck(computers);
  return <div className="max-w-4xl space-y-3">
    <SettingsCard label={UPDATES_SETTING}>
      <SettingsCardRow title={UPDATES_SETTING} description={<>
        <p role="status">{describeUpdates(summary)}</p>
        {ready > 0 && ready < available && <p>{available - ready} of them {available - ready === 1 ? "needs" : "need"} you to do something first.</p>}
        {checked !== null && !loading && <p className="mt-0.5 text-xs text-muted-foreground/80">Last checked {now - checked < MINUTE_MS ? "just now" : relative(new Date(checked), now)}</p>}
      </>} control={<>
        <Button variant="ghost" size="sm" className="text-muted-foreground" disabled={loading} onClick={store.recheck}><RefreshCw className="size-3.5" aria-hidden="true" />Check again</Button>
        {ready > 0 && <Button size="sm" onClick={() => store.updateAll(computers)}>Update all {ready}</Button>}
      </>} />
    </SettingsCard>
    {computers.map((updates) => <ComputerUpdatesCard key={updates.computer ?? "this-computer"} updates={updates} />)}
  </div>;
}
