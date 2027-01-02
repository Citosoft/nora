import { Text, View } from "react-native";
import type { ConversationView } from "@shared/types/conversation/conversationView.types";
import { TURN_ACTIVITY_ORBS } from "@shared/conversations/turnActivityOrbs";
import type { TurnStatus as TurnStatusValue } from "@/types/conversationState.types";
import type { Theme } from "@/types/theme.types";
import { spacing, type } from "@/theme/tokens";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { useTheme } from "@/hooks/useTheme";
import { SpeakerAvatar } from "@/components/common/SpeakerAvatar";
import { Icon } from "@/components/common/Icon";
import { ThinkingOrb } from "@/components/visuals/ThinkingOrb";

export function TurnStatus({ view, status: { activity, label } }: { view: ConversationView; status: TurnStatusValue }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const bot = view.header.conversation.direct;
  if (!label) return null;
  return <View style={styles.row} accessibilityRole="status" accessibilityLiveRegion="polite">
    {activity && bot ? <SpeakerAvatar botId={bot.botId} avatar={bot.avatar} name={bot.name} size={30} state="working" /> : activity ? <ThinkingOrb state={TURN_ACTIVITY_ORBS[activity.kind]} /> : <Icon name="time-outline" size={16} color={colors.textMuted} />}
    <Text style={styles.text}>{label}</Text>
  </View>;
}

const createStyles = (theme: Theme) => ({
  row: { flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.sm },
  text: { ...type.subheadline, color: theme.colors.textMuted, flexShrink: 1 }
});
