import { PLAN_SETTING } from "@/components/app/constants/deviceSettings";
import { useRemoteRuntimes } from "@/components/app/hooks/useRemoteRuntimes";
import { useThreadTime } from "@/components/app/hooks/useThreadTime";
import { serverBotsStatus } from "@/components/app/logic/plan/serverBots";
import { UpgradeActions } from "@/components/app/shared/UpgradeActions";
import { NORA_PLUS_NAME } from "@shared/remote-access/plan";
import { SettingsCard, SettingsCardRow } from "../settingsUi";

/** What the account's plan covers, once the account service has said. */
export function PlanCard() {
  const { plan } = useRemoteRuntimes();
  const now = useThreadTime();
  if (!plan) return null;
  const serverBots = serverBotsStatus(plan, now);
  return <SettingsCard label={PLAN_SETTING}>
    <SettingsCardRow title={`${PLAN_SETTING}: ${plan.plan === "plus" ? NORA_PLUS_NAME : "Free"}`} searchTitle={PLAN_SETTING}
      description={<>
        <p>Up to {plan.maxRuntimes} computers and servers, this one included.</p>
        {serverBots !== null && <p>Bots on servers: {serverBots}</p>}
      </>}
      control={plan.plan === "free" && plan.upgradeUrl ? <UpgradeActions url={plan.upgradeUrl} /> : undefined} />
  </SettingsCard>;
}
