import { View } from "react-native";
import type { SidebarBotsProps } from "@/types/sidebar.types";
import { routes } from "@/navigation/routes";
import { botChatHref } from "@/state/botChats";
import { capabilityGate } from "@shared/remote-access/client/runtimeCompatibility";
import { useBotCards } from "@/hooks/useBotCards";
import { useRuntimeSession } from "@/hooks/useRuntimeSession";
import { useTheme } from "@/hooks/useTheme";
import { BotStrip } from "@/components/bots/BotStrip";
import { HeadingAction } from "@/components/common/HeadingAction";
import { SidebarHeading } from "./SidebarHeading";

/** Bots as a strip of faces, so any number of them takes one row above the chats. */
export function SidebarBots({ runtimeId, projectId, activeConversationId, summaries, persistent, onNavigate }: SidebarBotsProps) {
  const { colors } = useTheme();
  const lookup = useRuntimeSession(runtimeId);
  const info = lookup.status === "ready" && lookup.snapshot.info.status === "ready" ? lookup.snapshot.info.value : null;
  const canManage = capabilityGate(info, "bots.manage").enabled;
  const { cards } = useBotCards(lookup.status === "ready" && capabilityGate(info, "bots.chat").enabled ? lookup.session : null, summaries);
  if (!cards.length && !canManage) return null;
  return (
    <View>
      <SidebarHeading title="Bots" action={<HeadingAction label="See all" accessibilityLabel="See all bots" onPress={() => onNavigate(routes.bots(runtimeId))} />} />
      <BotStrip cards={cards} activeConversationId={activeConversationId} scrollBar={persistent} background={colors.sidebar}
        onOpen={(bot) => onNavigate(botChatHref(runtimeId, bot), "replace")} onCreate={canManage ? () => onNavigate(routes.createBot(runtimeId, projectId)) : undefined} />
    </View>
  );
}
