import { X } from "lucide-react";
import { useRemoteRuntimes } from "@/components/app/hooks/useRemoteRuntimes";
import { useThreadTime } from "@/components/app/hooks/useThreadTime";
import { useTrialStartSeen } from "@/components/app/hooks/useTrialStartSeen";
import { serverBotsNotice } from "@shared/remote-access/serverBotsNotice";
import { trialStartSeen } from "@/components/app/logic/plan/trialStartSeen";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ServerBotsPlanNoticeProps } from "@/components/app/types/plan.types";
import { UpgradeActions } from "./UpgradeActions";

/** How long bots on servers can be used on this plan; nothing on an account without a server. */
export function ServerBotsPlanNotice({ place, className }: ServerBotsPlanNoticeProps) {
  const { hosts, plan } = useRemoteRuntimes();
  const now = useThreadTime();
  const startSeen = useTrialStartSeen();
  const notice = hosts.some((host) => host.runtime.environment === "server") ? serverBotsNotice(plan, place, now, startSeen) : null;
  if (!notice) return null;
  const { startOf } = notice;
  return <div role="status" className={cn("space-y-1.5 text-xs", notice.ended ? "text-foreground" : "text-muted-foreground", className)}>
    <div className="flex items-start gap-1">
      <p className="min-w-0 flex-1">{notice.text}</p>
      {startOf !== null && <Button type="button" variant="ghost" size="icon" className="-mr-1 -mt-0.5 size-5 shrink-0" aria-label="Dismiss" tooltip="Dismiss" onClick={() => trialStartSeen.dismiss(startOf)}>
        <X className="size-3" aria-hidden="true" /></Button>}
    </div>
    {notice.upgradeUrl && <UpgradeActions url={notice.upgradeUrl} />}
  </div>;
}
