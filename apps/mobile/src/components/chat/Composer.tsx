import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Text, TextInput, View, type TextInputKeyPressEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { ComposerProps } from "@/types/composer.types";
import type { TextInputHandle } from "@/types/platform.types";
import type { Theme } from "@/types/theme.types";
import { layout, radii, spacing, type } from "@/theme/tokens";
import { composerInput } from "@/platform/composerInput";
import { haptics } from "@/platform/haptics";
import { useDictation } from "@/hooks/useDictation";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { EdgeFade } from "@/components/common/EdgeFade";
import { Glass } from "@/components/common/Glass";
import { OptionsMenu } from "@/components/common/OptionsMenu";
import { ComposerAction } from "./ComposerAction";
import { ComposerAttachments } from "./ComposerAttachments";

/** How far the fade under the field reaches up behind it, and behind the notice below it when there is one. */
const fieldFade = spacing.xxl;
const noticeFade = 48;

/**
 * With a model to choose, a card like Claude's: the message on top; attach, model, dictation and send along the bottom.
 * Without one, a single slim row like a messaging app's, which grows with the message. Both are glass over the messages behind them.
 */
export function Composer({ disabledReason, draft, onDraftChange, onSend, placeholder = "Message Nora", context, attachments, stop, autoFocus = false }: ComposerProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const locked = useRef(false);
  const input = useRef<TextInputHandle>(null);
  const latestDraft = useRef(draft);
  useEffect(() => { latestDraft.current = draft; }, [draft]);
  useLayoutEffect(() => composerInput.fitHeight(input.current), [draft]);
  const dictation = useDictation(draft, onDraftChange);

  const hasContent = Boolean(draft.trim() || attachments?.files.length);
  const canSend = !disabledReason && hasContent && !sending && !attachments?.busy;
  const showStop = stop && !hasContent;
  const send = async (): Promise<void> => {
    if (!canSend || locked.current) return;
    locked.current = true;
    dictation.stop();
    haptics.send();
    setSending(true); setError(null);
    // The message shows in the chat straight away, so it must not also sit in the field while the computer confirms it.
    onDraftChange("");
    try {
      await onSend({ instruction: draft, attachments: attachments?.files.map((entry) => entry.file) });
      attachments?.clear();
    }
    catch (cause) {
      if (!latestDraft.current) onDraftChange(draft);
      setError(cause instanceof Error ? cause.message : "Your message could not be saved. Try again.");
    }
    finally { locked.current = false; setSending(false); }
  };
  const onKeyPress = (event: TextInputKeyPressEvent): void => {
    if (!composerInput.sendsOnEnter(event)) return;
    event.preventDefault();
    void send();
  };
  const notice = error ?? dictation.error ?? disabledReason;
  const slim = !context;
  const cannotAdd = Boolean(disabledReason) || sending;
  const addFiles = attachments ? (
    <OptionsMenu label="Add photos or files" title="Add to your message" message="Up to 10 files, 20 MB each" disabled={cannotAdd || attachments.busy}
      options={[
        { afterDismiss: true, label: "Photo library", icon: "images-outline", onPress: () => void attachments.pick("photos") },
        { afterDismiss: true, label: "Take a photo", icon: "camera-outline", onPress: () => void attachments.pick("camera") },
        { afterDismiss: true, label: "Browse files", icon: "folder-open-outline", onPress: () => void attachments.pick("files") }
      ]}>
      {(open) => <ComposerAction label="Add photos or files" icon="add" busy={attachments.busy} disabled={cannotAdd} standalone={slim} onPress={open} />}
    </OptionsMenu>
  ) : null;
  const dictate = dictation.available ? <ComposerAction label={dictation.listening ? "Stop dictating" : "Dictate"} icon={dictation.listening ? "mic" : "mic-outline"} busy={false}
    disabled={Boolean(disabledReason)} active={dictation.listening} onPress={() => { haptics.select(); dictation.toggle(); }} /> : null;
  const submit = showStop ? <ComposerAction label="Stop the agent" icon="stop" busy={stop.busy} disabled={stop.disabled} onPress={() => { haptics.warning(); stop.onStop(); }} filled />
    : <ComposerAction label="Send message" icon="arrow-up" busy={sending} disabled={!canSend} onPress={() => void send()} filled />;
  const below = insets.bottom + spacing.sm;
  return <View pointerEvents="box-none" style={[styles.dock, { paddingBottom: below }]}>
    <View pointerEvents="none" style={[styles.fade, { height: below + (notice ? noticeFade : fieldFade) }]}><EdgeFade edge="bottom" /></View>
    <View pointerEvents="box-none" style={styles.row}>
      {slim ? addFiles : null}
      <Glass readable style={[styles.card, slim && styles.slimCard, focused && styles.focused]}>
        {attachments ? <ComposerAttachments value={attachments} disabled={sending} /> : null}
        <View style={slim ? styles.slimRow : undefined}>
          <TextInput ref={input} value={draft} onChangeText={(text) => { dictation.stop(); onDraftChange(text); }} multiline editable={!disabledReason} autoFocus={autoFocus}
            placeholder={disabledReason ? "Can't send right now" : dictation.listening ? "Listening…" : placeholder} placeholderTextColor={colors.textMuted} textAlignVertical="top"
            onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onKeyPress={onKeyPress}
            accessibilityLabel="Message" accessibilityHint={disabledReason ?? undefined} style={[styles.input, slim && styles.slimInput, composerInput.style]} maxLength={100_000} />
          {slim ? <>{dictate}{hasContent || showStop || !dictation.available ? submit : null}</> : (
            <View style={styles.actions}>
              {addFiles}
              <View style={styles.context}>{context}</View>
              {dictate}
              {submit}
            </View>
          )}
        </View>
      </Glass>
    </View>
    {notice ? <Text selectable style={[styles.reason, notice !== disabledReason && styles.error]} accessibilityRole={notice !== disabledReason ? "alert" : undefined}>{notice}</Text> : null}
  </View>;
}

const createStyles = (theme: Theme) => ({
  dock: { width: "100%" as const, maxWidth: layout.chatColumnWidth, alignSelf: "center" as const, paddingHorizontal: spacing.md, paddingTop: spacing.xs, gap: spacing.xs },
  fade: { position: "absolute" as const, left: 0, right: 0, bottom: 0 },
  row: { flexDirection: "row" as const, alignItems: "flex-end" as const, gap: spacing.xs },
  card: { flex: 1, minWidth: 0, borderRadius: radii.xl, paddingHorizontal: spacing.xs + 2, paddingTop: spacing.xs, paddingBottom: spacing.xs + 2 },
  slimCard: { paddingTop: spacing.xxs, paddingBottom: spacing.xxs, paddingHorizontal: spacing.xs },
  slimRow: { flexDirection: "row" as const, alignItems: "flex-end" as const },
  slimInput: { flex: 1, minWidth: 0 },
  focused: { borderColor: theme.colors.textTertiary },
  input: { ...type.input, minHeight: 44, maxHeight: layout.composerMaxHeight, color: theme.colors.text, paddingVertical: spacing.sm + 2, paddingHorizontal: spacing.sm + 2 },
  actions: { flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.xxs },
  context: { flex: 1, minWidth: 0, flexDirection: "row" as const },
  reason: { ...type.footnote, color: theme.colors.textMuted, textAlign: "center" as const },
  error: { color: theme.colors.danger }
});
