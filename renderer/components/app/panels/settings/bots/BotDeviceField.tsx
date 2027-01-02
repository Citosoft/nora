import { useRemoteHost } from "@/components/app/hooks/useRemoteHost";
import { useRemoteRuntimes } from "@/components/app/hooks/useRemoteRuntimes";
import { useThreadTime } from "@/components/app/hooks/useThreadTime";
import { serverBotsEnded } from "@shared/remote-access/serverBotsNotice";
import { botDeviceProblem } from "@/components/app/logic/remote-runtimes/botChanges";
import { ServerBotsPlanNotice } from "@/components/app/shared/ServerBotsPlanNotice";
import { DeviceSelect } from "@/components/app/shared/DeviceSelect";
import type { BotDeviceFieldProps } from "@/components/app/types/botEditor.types";

/** Which of the account's devices a new bot is made on; nothing while this is the only one. */
export function BotDeviceField({ id, disabled, onChange }: BotDeviceFieldProps) {
  const { hosts, plan } = useRemoteRuntimes();
  const ended = serverBotsEnded(plan, useThreadTime());
  const runtimeId = useRemoteHost()?.runtimeId ?? null;
  const onServer = hosts.some(({ runtime }) => runtime.runtimeId === runtimeId && runtime.environment === "server");
  if (!hosts.length) return null;
  return <div className="space-y-1.5 text-sm">
    <label htmlFor={id} className="font-medium">Device</label>
    <DeviceSelect id={id} hosts={hosts} runtimeId={runtimeId} disabled={disabled} problemOf={(host) => botDeviceProblem(host, ended)} onChange={onChange} />
    {(onServer || ended) && <ServerBotsPlanNotice place="choosing" />}
  </div>;
}
