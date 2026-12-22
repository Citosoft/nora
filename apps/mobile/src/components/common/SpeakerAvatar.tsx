import { Animated } from "react-native";
import Svg, { Circle, G, Rect } from "react-native-svg";
import { isNoraChat } from "@shared/bots/noraChat";
import type { SpeakerAvatarProps } from "@/types/bot.types";
import { noraMark } from "@/state/noraMark";
import { useRocking } from "@/hooks/useRocking";
import { useTheme } from "@/hooks/useTheme";
import { BotAvatar } from "./BotAvatar";

/** Who is speaking in a chat: Nora is the app itself, so she wears the app's mark instead of a generated face. */
export function SpeakerAvatar({ botId, ...avatar }: SpeakerAvatarProps) {
  return isNoraChat(botId) ? <NoraFace {...avatar} /> : <BotAvatar {...avatar} />;
}

/** The mark on a disc of the theme's ink, so it stands out in both themes. Moves while working and has a ring while waiting for you, like a bot's face. */
function NoraFace({ name, size = 24, state = "idle" }: Omit<SpeakerAvatarProps, "botId">) {
  const { colors } = useTheme();
  return (
    <Animated.View accessibilityLabel={`${name}'s avatar`} accessibilityRole="image" style={[{ width: size, height: size }, useRocking(state === "working")]}>
      <Svg viewBox="0 0 100 100" width={size} height={size}>
        {state === "waiting" ? <Circle cx={50} cy={50} r={48.5} fill="none" stroke={colors.tones.attention.solid} strokeWidth={3} /> : null}
        <Circle cx={50} cy={50} r={state === "waiting" ? 44 : 48} fill={colors.text} />
        <G>{noraMark.map(({ opacity, ...cell }) => <Rect key={`${cell.x}/${cell.y}`} {...cell} rx={0.6} fill={colors.background} fillOpacity={opacity} />)}</G>
      </Svg>
    </Animated.View>
  );
}
