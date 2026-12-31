import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { BOT_AVATAR_EYES, BOT_AVATAR_PALETTES, BOT_AVATAR_SHAPES } from "@shared/bots/avatarOptions";
import { BOT_AVATAR_SURFACES } from "@shared/bots/avatar/palettes";
import { randomBotAvatarSeed, resolveBotAvatar } from "@shared/bots/avatar/resolve";
import type { BotAvatarPickerProps } from "@/types/bot.types";
import type { Theme } from "@/types/theme.types";
import { layout, radii, spacing, type } from "@/theme/tokens";
import { botTint } from "@/state/botAppearance";
import { haptics } from "@/platform/haptics";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { BotAvatar } from "@/components/common/BotAvatar";
import { Button } from "@/components/common/Button";

/** The bot's face, large, on its own colour, with a button that rolls a new one. */
export function BotAvatarStage({ avatar, name, onChange }: BotAvatarPickerProps) {
  const styles = useThemedStyles(createStyles);
  const { scheme } = useTheme();
  return (
    <View style={[styles.stage, { backgroundColor: botTint(avatar, scheme) }]}>
      <BotAvatar avatar={avatar} name={name} size={112} />
      <Button label="Surprise me" variant="ghost" compact onPress={() => { haptics.select(); onChange({ seed: randomBotAvatarSeed() }); }} />
    </View>
  );
}

/** Every colour, shape and pair of eyes to tap; the shapes and eyes are drawn on the bot itself. */
export function BotAvatarOptions({ avatar, onChange }: Omit<BotAvatarPickerProps, "name">) {
  const styles = useThemedStyles(createStyles);
  const current = resolveBotAvatar(avatar);
  const pick = (part: Partial<typeof current>): void => { haptics.select(); onChange({ ...avatar, ...part }); };
  return (
    <View style={styles.root}>
      <Group label="Colour">
        {BOT_AVATAR_PALETTES.map((palette) => <Option key={palette} label={palette} selected={palette === current.palette} onPress={() => pick({ palette })}>
          <View style={[styles.swatch, { backgroundColor: BOT_AVATAR_SURFACES[palette].body }]} /></Option>)}
      </Group>
      <Group label="Shape">
        {BOT_AVATAR_SHAPES.map((shape) => <Option key={shape} label={shape} selected={shape === current.shape} onPress={() => pick({ shape })}>
          <BotAvatar avatar={{ ...current, shape }} name={shape} size={40} /></Option>)}
      </Group>
      <Group label="Eyes">
        {BOT_AVATAR_EYES.map((eyes) => <Option key={eyes} label={eyes} selected={eyes === current.eyes} onPress={() => pick({ eyes })}>
          <BotAvatar avatar={{ ...current, eyes }} name={eyes} size={40} /></Option>)}
      </Group>
    </View>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.group}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.options} accessibilityRole="radiogroup" accessibilityLabel={label}>{children}</View>
    </View>
  );
}

function Option({ label, selected, onPress, children }: { label: string; selected: boolean; onPress: () => void; children: ReactNode }) {
  const styles = useThemedStyles(createStyles);
  return <Pressable accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: selected }} onPress={onPress}
    style={({ pressed }) => [styles.option, selected && styles.selected, pressed && styles.pressed]}>{children}</Pressable>;
}

const createStyles = (theme: Theme) => ({
  root: { gap: spacing.lg, paddingHorizontal: layout.gutter },
  stage: { marginHorizontal: layout.gutter, alignItems: "center" as const, gap: spacing.sm, paddingTop: spacing.xl, paddingBottom: spacing.md, borderRadius: radii.xl },
  group: { gap: spacing.xs },
  label: { ...type.subheadline, color: theme.colors.textMuted, paddingHorizontal: spacing.sm },
  options: { flexDirection: "row" as const, flexWrap: "wrap" as const },
  option: { width: 52, height: 52, alignItems: "center" as const, justifyContent: "center" as const, borderRadius: radii.md, borderWidth: 2, borderColor: "transparent" },
  selected: { borderColor: theme.colors.accent },
  pressed: { opacity: 0.55 },
  swatch: { width: 32, height: 32, borderRadius: 16 }
});
