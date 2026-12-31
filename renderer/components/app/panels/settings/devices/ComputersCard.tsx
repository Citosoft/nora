import { useEffect, useState } from "react";
import { Plus, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ADD_SERVER_SETTING, COMPUTERS_SETTING } from "@/components/app/constants/deviceSettings";
import { useRemoteRuntimes, useRemoteRuntimesStore } from "@/components/app/hooks/useRemoteRuntimes";
import { otherComputersNotice } from "@/components/app/logic/remote-runtimes/hosts";
import { settingAnchorAttributes } from "@/components/app/logic/settingsSearch";
import { ServerSetupForm } from "@/components/app/shared/ServerSetupForm";
import type { ComputersCardProps } from "@/components/app/types/remoteAccess.types";
import type { AddedServer } from "@/components/app/types/serverSetup.types";
import { SettingsCard, SettingsCardRow, settingRevealHighlightClassName } from "../settingsUi";
import { OtherComputerSettingsRow } from "./OtherComputerSettingsRow";
import { ThisComputerRow } from "./ThisComputerRow";

/** Every computer and server on the account, this one first, and adding a server. */
export function ComputersCard({ onOpenUpdates, ...own }: ComputersCardProps) {
  const store = useRemoteRuntimesStore();
  const state = useRemoteRuntimes();
  const [adding, setAdding] = useState(false);
  const [working, setWorking] = useState(false);
  const [added, setAdded] = useState<AddedServer | null>(null);
  useEffect(() => { store.refresh(); }, [store]);
  const notice = otherComputersNotice(state);
  const signedOut = state.status === "signed-out";
  return <SettingsCard label={COMPUTERS_SETTING}>
    <SettingsCardRow title={COMPUTERS_SETTING} description="Where your agents can work. Switch between them at the top of the sidebar."
      control={<>
        <Button variant="ghost" size="icon" className="size-8 text-muted-foreground" aria-label="Refresh computers and servers" tooltip="Refresh"
          disabled={state.status === "loading" || signedOut} onClick={store.refresh}><RefreshCw className="size-3.5" aria-hidden="true" /></Button>
        <span {...settingAnchorAttributes(ADD_SERVER_SETTING)} className={`rounded-md ${settingRevealHighlightClassName}`}>
          <Button variant="outline" size="sm" aria-expanded={adding} disabled={working || signedOut} onClick={() => { setAdded(null); setAdding(!adding); }}>
            {adding ? "Close" : <><Plus className="size-3.5" aria-hidden="true" />{ADD_SERVER_SETTING}</>}</Button></span>
      </>} />
    {adding && !signedOut && <div className="space-y-3 px-5 py-4">
      <p className="text-sm text-muted-foreground">Run agents on your own Linux server. Nora installs what it needs over SSH.</p>
      <ServerSetupForm className="space-y-3" onWorkingChange={setWorking} onAdded={(server) => { setAdded(server); setAdding(false); }} />
    </div>}
    {added && <p role="status" className="px-5 py-3 text-sm text-muted-foreground">The server was added.{added.note && ` ${added.note}`}</p>}
    <ThisComputerRow {...own} />
    {state.hosts.map((host) => <OtherComputerSettingsRow key={host.runtime.runtimeId} host={host} onOpenUpdates={onOpenUpdates} />)}
    {notice && <p role={state.status === "error" ? "alert" : "status"} className={`px-5 py-3 text-sm ${state.status === "error" ? "text-destructive" : "text-muted-foreground"}`}>{notice}</p>}
  </SettingsCard>;
}
