import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { areQuestionAnswersComplete, isQuestionRequired, normalizeQuestionAnswers } from "@shared/conversations/questionAnswers";
import type { NativeQuestionsProps, QuestionAnswers } from "@/components/app/types/nativeQuestions.types";
import { NativeQuestionField } from "./NativeQuestionField";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";

export function NativeQuestions({ request, disabled, submitLabel = "Send answers", onRespond }: NativeQuestionsProps) {
  const [answers, setAnswers] = useState<QuestionAnswers>({});
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitting = useRef(false);
  const normalizedAnswers = normalizeQuestionAnswers(request.questions, answers);
  const complete = areQuestionAnswersComplete(request.questions, normalizedAnswers);
  const hasOptional = request.questions.some((question) => !isQuestionRequired(question));
  const locked = disabled || sending;
  return <form className="space-y-3" aria-label="Answer agent questions" aria-busy={sending}
    onSubmit={async (event) => {
      event.preventDefault();
      if (locked || submitting.current || !complete || Date.parse(request.expiresAt) <= Date.now()) return;
      submitting.current = true;
      setSending(true);
      setError(null);
      try { await onRespond({ kind: "question", answers: normalizedAnswers }); }
      catch (cause) { setError(readIpcErrorMessage(cause, "Your answers could not be sent. Try again.")); }
      finally { submitting.current = false; setSending(false); }
    }}>
    <div className="max-h-[45vh] space-y-5 overflow-y-auto p-1">
      {request.questions.map((question) => <NativeQuestionField key={question.id} question={question}
        answers={answers[question.id] ?? []} disabled={locked}
        onChange={(values) => setAnswers((current) => ({ ...current, [question.id]: values }))} />)}
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
      <p className="text-xs text-muted-foreground">
        {complete ? "Ready to send." : hasOptional ? "Answer every required question to continue." : "Answer every question to continue."}
      </p>
      <Button type="submit" disabled={locked || !complete}>{sending || request.status === "responding" ? "Sending answers…" : submitLabel}</Button>
    </div>
  </form>;
}
