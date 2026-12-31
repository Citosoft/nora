import { useState } from "react";
import { NORA_PLUS_NAME } from "@shared/remote-access/plan";
import { noraSystemClient } from "@/components/app/clients/noraSystemClient";
import { useRemoteRuntimesStore } from "@/components/app/hooks/useRemoteRuntimes";
import { Button } from "@/components/ui/button";
import type { UpgradeActionsProps } from "@/components/app/types/plan.types";

/** Opens the subscription page, then offers to look again, because subscribing happens in the browser. */
export function UpgradeActions({ url }: UpgradeActionsProps) {
  const store = useRemoteRuntimesStore();
  const [opened, setOpened] = useState(false);
  return <div className="flex flex-wrap gap-1.5">
    <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={() => { setOpened(true); void noraSystemClient.openExternalUrl(url); }}>Get {NORA_PLUS_NAME}</Button>
    {opened && <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={store.refresh}>I’ve subscribed</Button>}
  </div>;
}
