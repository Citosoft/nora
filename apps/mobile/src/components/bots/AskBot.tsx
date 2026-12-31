import { View } from "react-native";
import { router } from "expo-router";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import { spacing } from "@/theme/tokens";
import { routes } from "@/navigation/routes";
import { botChatHref } from "@/state/botChats";
import { useBotCards } from "@/hooks/useBotCards";
import { useConversationList } from "@/hooks/useConversationList";
import { useTheme } from "@/hooks/useTheme";
import { HeadingAction } from "@/components/common/HeadingAction";
import { SectionHeader } from "@/components/common/SectionHeader";
import { BotStrip } from "./BotStrip";

/** The other way to start: a bot instead of a new chat, right on the screen the app opens to. */
export function AskBot({ session, runtimeId }: { session: RuntimeSession; runtimeId: string }) {
  const { colors } = useTheme();
  const { state } = useConversationList(session);
  const { cards } = useBotCards(session, state.status === "ready" ? state.value : []);
  if (!cards.length) return null;
  return (
    <View style={{ paddingBottom: spacing.md }}>
      <SectionHeader title="Or message a bot" action={<HeadingAction label="See all" accessibilityLabel="See all bots" onPress={() => router.push(routes.bots(runtimeId))} />} />
      <View style={{ paddingHorizontal: spacing.md }}>
        <BotStrip cards={cards} background={colors.background} onOpen={(bot) => router.replace(botChatHref(runtimeId, bot))} />
      </View>
    </View>
  );
}
