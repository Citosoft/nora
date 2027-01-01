import { Animated, StyleSheet, View } from "react-native";
import { isNoraChat } from "@shared/bots/noraChat";
import type { SpeakerAvatarProps } from "@/types/bot.types";
import { useRocking } from "@/hooks/useRocking";
import { useTheme } from "@/hooks/useTheme";
import { BotAvatar } from "./BotAvatar";
import { NoraMark } from "./NoraMark";

/** Who is speaking in a chat: Nora is the app itself, so it wears the app's mark instead of a generated face. */
export function SpeakerAvatar({ botId, ...avatar }: SpeakerAvatarProps) {
  return isNoraChat(botId) ? <NoraFace {...avatar} /> : <BotAvatar {...avatar} />;
}

/** The mark leaves a little room at the edge, and more when the waiting ring goes round it. */
const markScale = { plain: 0.92, ringed: 0.76 } as const;

/** Moves while working and has a ring while waiting for you, like a bot's face. */
function NoraFace({ name, size = 24, state = "idle" }: Omit<SpeakerAvatarProps, "botId">) {
  const { colors } = useTheme();
  const waiting = state === "waiting";
  return (
    <Animated.View accessibilityLabel={`${name}'s avatar`} accessibilityRole="image" style={[styles.face, { width: size, height: size }, useRocking(state === "working")]}>
      {waiting ? <View style={[StyleSheet.absoluteFill, { borderRadius: size / 2, borderWidth: size * 0.03, borderColor: colors.tones.attention.solid }]} /> : null}
      <NoraMark size={size * (waiting ? markScale.ringed : markScale.plain)} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({ face: { alignItems: "center", justifyContent: "center" } });
