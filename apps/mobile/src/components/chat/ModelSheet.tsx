import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import type { ProviderPickerProps } from "@/types/providerPicker.types";
import type { Theme } from "@/types/theme.types";
import { radii, spacing, type } from "@/theme/tokens";
import { providerSelection, selectModel } from "@/state/providerPicker";
import { haptics } from "@/platform/haptics";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { useTheme } from "@/hooks/useTheme";
import { Banner } from "@/components/common/Banner";
import { BottomSheet } from "@/components/common/BottomSheet";
import { Button } from "@/components/common/Button";
import { ChoiceChips } from "@/components/common/ChoiceChips";
import { Icon } from "@/components/common/Icon";
import { ProviderIcon } from "@/components/common/ProviderIcon";
import { ProviderUsageLink } from "@/components/usage/ProviderUsageLink";

const defaultReasoning = "default";
const sentence = (text: string): string => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/** Everything about how the next message runs, on one sheet instead of nested menus. */
export function ModelSheet({ providers, value, onChange, problem, onRefresh, usage, visible, onClose }: ProviderPickerProps & { visible: boolean; onClose: () => void }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { catalog, model } = providerSelection(providers, value);
  const efforts = catalog?.capabilities.reasoning ? model?.reasoningEfforts ?? [] : [];
  const signedIn = providers.filter((entry) => entry.catalog.authentication !== "required" && entry.catalog.models.length > 0);
  return (
    <BottomSheet visible={visible} title="Model and permissions" onClose={onClose}>
      {problem ? <Banner tone="attention" title="Models need another look" message={problem} action={onRefresh ? <Button label="Refresh models" compact onPress={onRefresh} /> : undefined} /> : null}
      {usage && value ? <ProviderUsageLink source={usage} kind={value.kind} onOpen={onClose} /> : null}
      {value && catalog && catalog.policies.length ? (
        <Group title="Permissions" note="What the agent may do on your computer without asking.">
          <ChoiceChips label="Permissions" selectedId={value.permissionPolicy} onSelect={(permissionPolicy) => onChange({ ...value, permissionPolicy })}
            options={catalog.policies.map((policy) => ({ id: policy.id, text: policy.label, warning: policy.posture === "full" }))} />
        </Group>
      ) : null}
      {value && efforts.length ? (
        <Group title="Reasoning">
          <ChoiceChips label="Reasoning" selectedId={value.reasoning ?? defaultReasoning} onSelect={(id) => onChange({ ...value, reasoning: efforts.find((effort) => effort === id) ?? null })}
            options={[{ id: defaultReasoning, text: "Default" }, ...efforts.map((effort) => ({ id: effort, text: sentence(effort) }))]} />
        </Group>
      ) : null}
      {signedIn.map((entry) => (
        <Group key={`${entry.catalog.kind}/${entry.catalog.instanceId}`} title={entry.label}>
          <View style={styles.models} accessibilityRole="radiogroup" accessibilityLabel={`${entry.label} models`}>
            {entry.catalog.models.map((option) => {
              const selected = entry.catalog === catalog && option.id === value?.model;
              return (
                <Pressable key={option.id} accessibilityRole="radio" accessibilityState={{ checked: selected }} accessibilityLabel={option.name}
                  onPress={() => { haptics.select(); onChange(selectModel(entry.catalog, option.id, value)); }}
                  style={({ pressed }) => [styles.model, selected && styles.selected, pressed && styles.pressed]}>
                  <ProviderIcon kind={entry.catalog.kind} size={20} />
                  <Text style={styles.name} numberOfLines={1}>{option.name}</Text>
                  {selected ? <Icon name="checkmark" size={20} color={colors.accent} /> : null}
                </Pressable>
              );
            })}
          </View>
        </Group>
      ))}
    </BottomSheet>
  );
}

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.group}>
      <View style={styles.title}>
        <Text style={styles.heading} accessibilityRole="header">{title}</Text>
        {note ? <Text style={styles.note}>{note}</Text> : null}
      </View>
      {children}
    </View>
  );
}

const createStyles = (theme: Theme) => ({
  group: { gap: spacing.sm },
  title: { paddingHorizontal: spacing.xs },
  heading: { ...type.subheadline, fontWeight: "600" as const, color: theme.colors.text },
  note: { ...type.footnote, color: theme.colors.textMuted },
  models: { gap: spacing.xxs },
  model: { minHeight: 48, flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.md, paddingHorizontal: spacing.lg, borderRadius: radii.md },
  selected: { backgroundColor: theme.colors.accentFill },
  pressed: { backgroundColor: theme.colors.pressed },
  name: { ...type.callout, flex: 1, color: theme.colors.text }
});
