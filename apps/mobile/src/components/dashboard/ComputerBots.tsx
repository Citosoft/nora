import { View } from "react-native";
import { router } from "expo-router";
import type { ConversationSummary } from "@shared/types/conversation/queries.types";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import { spacing } from "@/theme/tokens";
import { routes } from "@/navigation/routes";
import { botChatHref } from "@/state/botChats";
import { useBotCards } from "@/hooks/useBotCards";
import { useIsWideLayout } from "@/hooks/useIsWideLayout";
import { HeadingAction } from "@/components/common/HeadingAction";
import { SectionHeader } from "@/components/common/SectionHeader";
import { BotGrid } from "@/components/bots/BotGrid";

interface ComputerBotsProps {
  session: RuntimeSession;
  runtimeId: string;
  summaries: readonly ConversationSummary[];
  canManage: boolean;
}

/** The bots on one computer: two rows of cards, with the rest a tap away. */
export function ComputerBots({ session, runtimeId, summaries, canManage }: ComputerBotsProps) {
  const { state, cards } = useBotCards(session, summaries);
  const shown = useIsWideLayout() ? 8 : 4;
  if (state.status === "loading" || (!cards.length && !canManage)) return null;
  return (
    <View style={{ gap: spacing.xs }}>
      <SectionHeader title="Bots" action={<HeadingAction label={cards.length > shown ? `All ${cards.length}` : "See all"} accessibilityLabel="See all bots" onPress={() => router.push(routes.bots(runtimeId))} />} />
      <BotGrid cards={cards.slice(0, shown)} onOpen={(bot) => router.push(botChatHref(runtimeId, bot))}
        onCreate={canManage && cards.length < shown ? () => router.push(routes.createBot(runtimeId)) : undefined} />
    </View>
  );
}
