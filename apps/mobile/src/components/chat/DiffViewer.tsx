import { useMemo, useState } from "react";
import { FlatList, Modal, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { DiffRow, FileChange } from "@/types/fileChanges.types";
import type { Theme } from "@/types/theme.types";
import { hairline, layout, monospaceFont, spacing, type } from "@/theme/tokens";
import { diffRows } from "@/state/fileChanges";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { BarIconButton } from "@/components/common/BarIconButton";
import { Icon } from "@/components/common/Icon";
import { ChangeCounts } from "./ChangeCounts";

interface DiffViewerProps {
  changes: readonly FileChange[];
  visible: boolean;
  onClose: () => void;
}

/** Every changed file on one full-screen page. Files and lines share one virtualised list, so long patches stay smooth. */
export function DiffViewer({ changes, visible, onClose }: DiffViewerProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const rows = useMemo(() => visible ? diffRows(changes, collapsed) : [], [changes, collapsed, visible]);
  const toggle = (path: string): void => setCollapsed((current) => {
    const next = new Set(current);
    if (!next.delete(path)) next.add(path);
    return next;
  });
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.page, { paddingTop: insets.top }]}>
        <View style={styles.bar}>
          <BarIconButton label="Close changes" onPress={onClose}><Icon name="close" size={25} color={colors.text} /></BarIconButton>
          <Text style={styles.title} accessibilityRole="header">{`${changes.length} ${changes.length === 1 ? "file" : "files"} changed`}</Text>
          <View style={styles.spacer} />
        </View>
        <FlatList data={rows} keyExtractor={(row) => row.key} initialNumToRender={40} contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xxl }}
          renderItem={({ item }) => <Row row={item} onToggle={toggle} />} />
      </View>
    </Modal>
  );
}

function Row({ row, onToggle }: { row: DiffRow; onToggle: (path: string) => void }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  if (row.kind === "note") return <Text style={styles.note}>{row.text}</Text>;
  if (row.kind === "line") {
    return <Text selectable style={[styles.line, styles[row.line.kind]]}>{row.line.text || " "}</Text>;
  }
  const { path, kind, counts } = row.change;
  const split = path.lastIndexOf("/") + 1;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${path}${kind ? `, ${kind}` : ""}`} accessibilityState={{ expanded: row.open }} onPress={() => onToggle(path)}
      style={({ pressed }) => [styles.file, pressed && styles.pressed]}>
      <Icon name={row.open ? "chevron-down" : "chevron-forward"} size={16} color={colors.textMuted} />
      <View style={styles.fileText}>
        <Text style={styles.fileName} numberOfLines={1}>{path.slice(split)}</Text>
        {split ? <Text style={styles.folder} numberOfLines={1} ellipsizeMode="head">{path.slice(0, split - 1)}</Text> : null}
      </View>
      {kind === "added" || kind === "deleted" ? <Text style={styles.folder}>{kind === "added" ? "New" : "Deleted"}</Text> : null}
      {counts ? <ChangeCounts counts={counts} /> : null}
    </Pressable>
  );
}

const createStyles = (theme: Theme) => ({
  page: { flex: 1, backgroundColor: theme.colors.background },
  bar: { height: layout.navBarHeight, flexDirection: "row" as const, alignItems: "center" as const, paddingHorizontal: spacing.sm, borderBottomWidth: hairline, borderBottomColor: theme.colors.separator },
  title: { ...type.headline, flex: 1, textAlign: "center" as const, color: theme.colors.text },
  spacer: { width: layout.minTouchTarget },
  file: { minHeight: layout.rowHeight, flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    backgroundColor: theme.colors.codeBackground, borderBottomWidth: hairline, borderBottomColor: theme.colors.separator },
  pressed: { opacity: 0.6 },
  fileText: { flex: 1, minWidth: 0 },
  fileName: { ...type.subheadline, fontWeight: "600" as const, color: theme.colors.text },
  folder: { ...type.caption, color: theme.colors.textMuted },
  note: { ...type.footnote, color: theme.colors.textMuted, padding: spacing.lg },
  line: { ...type.code, fontFamily: monospaceFont, color: theme.colors.text, paddingHorizontal: spacing.lg },
  context: {},
  addition: { backgroundColor: theme.colors.tones.success.background },
  deletion: { backgroundColor: theme.colors.tones.danger.background },
  metadata: { color: theme.colors.textMuted, paddingVertical: spacing.sm }
});
