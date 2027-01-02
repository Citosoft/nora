import { useState } from "react";
import { Linking, Platform } from "react-native";
import type { RuntimeInfo } from "@shared/types/remote-access/runtimeApi.types";
import type { ServerBotsNoticePlace } from "@shared/types/remote-access/plan.types";
import { NORA_PLUS_NAME } from "@shared/remote-access/plan";
import { serverBotsNotice } from "@shared/remote-access/serverBotsNotice";
import { hasLimitedBots } from "@/plan/botLimits";
import { useAccountPlan } from "@/hooks/useAccountPlan";
import { useNow } from "@/hooks/useNow";
import { Banner } from "@/components/common/Banner";
import { Button } from "@/components/common/Button";
import { Inset } from "@/components/common/Inset";

/** App stores don't let an app send people to another place to pay, so only the web app links to the subscription. */
const CAN_LINK_TO_PAYMENT = Platform.OS === "web";

/** How long bots on this server can be used on the account's plan; nothing on a computer whose bots are not limited. */
export function ServerBotsBanner({ info, place }: { info: RuntimeInfo | null; place: ServerBotsNoticePlace }) {
  const { plan, refresh } = useAccountPlan();
  const now = useNow();
  const [opened, setOpened] = useState(false);
  const notice = hasLimitedBots(info) ? serverBotsNotice(plan, place, now.getTime()) : null;
  // That a trial has begun was said where the bot was made.
  if (!notice || notice.startOf !== null) return null;
  const { upgradeUrl } = notice;
  const action = !CAN_LINK_TO_PAYMENT || !upgradeUrl ? undefined : opened ? <Button label="I’ve subscribed" compact onPress={refresh} />
    : <Button label={`Get ${NORA_PLUS_NAME}`} compact onPress={() => { setOpened(true); void Linking.openURL(upgradeUrl); }} />;
  return <Inset><Banner tone={notice.ended ? "attention" : "neutral"} title="Bots on servers" message={notice.text} action={action} /></Inset>;
}
