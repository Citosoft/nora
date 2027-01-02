import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { isQuestionRequired, questionOffersOther } from "@shared/conversations/questionAnswers";
import type { QuestionRequest, RequestResponse } from "@shared/types/conversation/contracts.types";
import type { Theme } from "@/types/theme.types";
import { radii, spacing, type } from "@/theme/tokens";
import { answersTo, buildAnswers, canLeaveQuestion, draftEntry, emptyDraft, toggleOption, toggleOther, typeOther } from "@/state/questionAnswers";
import { haptics } from "@/platform/haptics";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Button } from "@/components/common/Button";
import { TextField } from "@/components/common/TextField";
import { QuestionOptions } from "./QuestionOptions";

interface QuestionRequestCardProps {
  request: Pick<QuestionRequest, "questions">;
  disabled: boolean;
  busy: boolean;
  onDecide: (response: RequestResponse) => void;
}

/** Long enough to see the choice register before the next question replaces it. */
const advanceDelayMs = 220;

/** Asks one question at a time. Picking a single choice moves on by itself; the answers are sent together at the end. */
export function QuestionRequestCard({ request, disabled, busy, onDecide }: QuestionRequestCardProps) {
  const styles = useThemedStyles(createStyles);
  const [draft, setDraft] = useState(() => emptyDraft(request));
  const [step, setStep] = useState(0);
  const advance = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelAdvance = (): void => {
    if (advance.current) clearTimeout(advance.current);
    advance.current = null;
  };
  useEffect(() => cancelAdvance, []);

  const total = request.questions.length;
  const question = request.questions[step];
  if (!question) return null;
  const last = step === total - 1;
  const locked = disabled || busy;
  const entry = draftEntry(draft, question.id);
  const answered = answersTo(question, draft).length > 0;
  const answers = buildAnswers(request, draft);

  const go = (next: number): void => { cancelAdvance(); setStep(next); };
  const pick = (option: string): void => {
    haptics.select();
    setDraft((current) => toggleOption(current, question.id, option, question.multiple));
    if (question.multiple || last) return;
    cancelAdvance();
    advance.current = setTimeout(() => setStep(step + 1), advanceDelayMs);
  };
  const pickOther = (): void => {
    haptics.select();
    cancelAdvance();
    setDraft((current) => toggleOther(current, question.id, question.multiple));
  };
  const options = question.options.map((option) => ({ key: `option:${option}`, text: option, selected: entry.selected.includes(option), onPress: () => pick(option) }));
  const offersOther = questionOffersOther(question);
  const typing = !question.options.length || (offersOther && entry.otherOpen);
  const optional = isQuestionRequired(question) ? null : "Optional";
  const instruction = [!question.options.length ? null : question.multiple ? "Choose all that apply" : "Choose one", optional].filter(Boolean).join(" · ") || null;

  return (
    <View style={styles.body}>
      {total > 1 ? (
        <View style={styles.progress} accessibilityLabel={`Question ${step + 1} of ${total}`}>
          <View style={styles.track}>{request.questions.map((entryQuestion, index) => <View key={entryQuestion.id} style={[styles.segment, index <= step && styles.segmentDone]} />)}</View>
          <Text style={styles.hint}>{step + 1} of {total}</Text>
        </View>
      ) : null}
      <View style={styles.question}>
        <Text style={styles.text} accessibilityRole="header" accessibilityLiveRegion="polite">{question.text}</Text>
        {instruction ? <Text style={styles.hint}>{instruction}</Text> : null}
      </View>
      {options.length ? (
        <QuestionOptions label={question.text} multiple={question.multiple} disabled={locked}
          options={offersOther ? [...options, { key: "other", text: "Something else", selected: entry.otherOpen, onPress: pickOther }] : options} />
      ) : null}
      {typing ? (
        <TextField key={question.id} label="Your answer" hideLabel placeholder="Type your answer" value={entry.other} multiline autoFocus={offersOther}
          onChangeText={(other) => setDraft((current) => typeOther(current, question.id, other))} />
      ) : null}
      <View style={styles.actions}>
        {step > 0 ? <Button label="Back" disabled={locked} onPress={() => go(step - 1)} /> : null}
        <View style={styles.next}>
          {last ? <Button label={total > 1 ? "Send answers" : "Send answer"} variant="primary" busy={busy} disabled={locked || !answers || !canLeaveQuestion(question, draft)}
            onPress={() => { if (answers) onDecide({ kind: "question", answers }); }} />
            : <Button label={answered || !canLeaveQuestion(question, draft) ? "Next" : "Skip"} variant="primary" disabled={locked || !canLeaveQuestion(question, draft)} onPress={() => go(step + 1)} />}
        </View>
      </View>
    </View>
  );
}

const createStyles = (theme: Theme) => ({
  body: { gap: spacing.lg },
  progress: { flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.md },
  track: { flex: 1, flexDirection: "row" as const, gap: spacing.xs },
  segment: { flex: 1, height: 4, borderRadius: radii.pill, backgroundColor: theme.colors.fill },
  segmentDone: { backgroundColor: theme.colors.accent },
  question: { gap: spacing.xs },
  text: { ...type.headline, color: theme.colors.text },
  hint: { ...type.footnote, color: theme.colors.textMuted },
  actions: { flexDirection: "row" as const, gap: spacing.sm },
  next: { flex: 1 }
});
