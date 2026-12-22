import { useState } from "react";
import { Text, View } from "react-native";
import { Redirect } from "expo-router";
import type { Theme } from "@/types/theme.types";
import { layout, spacing, type } from "@/theme/tokens";
import { routes } from "@/navigation/routes";
import { detectInstallContext } from "@/platform/installContext";
import { helpPage } from "@/state/helpPages";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Icon } from "@/components/common/Icon";
import { Screen } from "@/components/common/Screen";
import { HelpEntry } from "@/components/help/HelpEntry";
import { StepNumber } from "@/components/help/StepNumber";

export function HelpScreen({ topic }: { topic: string }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const [context] = useState(detectInstallContext);
  const page = helpPage(topic, context);
  if (!page) return <Redirect href={routes.settings} />;
  const { body } = page;
  return (
    <Screen title={page.title} largeTitle narrow back={{ label: "Settings", fallbackHref: routes.settings }}>
      <View style={styles.page}>
        <Text style={styles.intro}>{page.intro}</Text>
        {body.kind === "steps"
          ? body.steps.map((step, index) => <HelpEntry key={step.title} item={step} leading={<StepNumber value={index + 1} />} />)
          : body.points.map((point) => <HelpEntry key={point.title} item={point} leading={<Icon name={point.icon} size={24} color={colors.text} />} />)}
      </View>
    </Screen>
  );
}

const createStyles = (theme: Theme) => ({
  page: { paddingHorizontal: layout.gutter + spacing.xs, gap: spacing.xl + spacing.xs },
  intro: { ...type.body, color: theme.colors.textMuted, marginTop: -spacing.sm }
});
