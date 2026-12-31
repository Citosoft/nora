import { FolderOpen, LoaderCircle, Unplug } from "lucide-react";
import { useRemoteMounts } from "@/components/app/hooks/useRemoteMounts";
import { formatRemoteMountTarget } from "@/components/app/logic/remoteMountPresentation";
import { Button } from "@/components/ui/button";
import { SettingsCard, SettingsCardRow } from "../settingsUi";

/** Server folders mounted on this computer before servers ran Nora themselves; absent when there are none. */
export function MountedFoldersCard() {
  const model = useRemoteMounts();
  if (!model?.mounts.length) return null;
  return <SettingsCard label="Mounted server folders">
    <SettingsCardRow title="Mounted server folders" description="These still work, with agents running on this computer. To run agents on the server instead, add it under Computers and servers." />
    {model.mounts.map((mount) => {
      const { localMount } = mount;
      const target = formatRemoteMountTarget(mount);
      const unmounting = localMount !== null && model.unmountingMountPoint === localMount;
      return <div key={`${mount.remote}:${localMount ?? ""}`} className="flex items-center gap-2 px-5 py-3">
        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{target}</span>
          <span className="block truncate text-xs text-muted-foreground" title={localMount ?? undefined}>{mount.remotePath || "/"}</span></span>
        {localMount && <>
          <Button type="button" variant="ghost" size="icon" className="size-7 shrink-0" tooltip="Choose repository here" aria-label={`Choose a repository in ${target}`}
            onClick={() => { void model.chooseProjectInMount(mount); }}><FolderOpen className="size-4" /></Button>
          <Button type="button" variant="ghost" size="icon" className="size-7 shrink-0" tooltip="Unmount" aria-label={`Unmount ${target}`} disabled={unmounting}
            onClick={() => { void model.unmount(localMount); }}>{unmounting ? <LoaderCircle className="size-4 animate-spin" /> : <Unplug className="size-4" />}</Button>
        </>}
      </div>;
    })}
  </SettingsCard>;
}
