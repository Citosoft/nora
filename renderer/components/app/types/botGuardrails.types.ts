import type { BotGuardrails, QuietHoursPolicy } from "@shared/types/bots/guardrails.types";

/** Editable routine guardrails; number fields stay raw text so partial input is representable and validated on its own. */
export interface BotGuardrailsDraft {
  quietHours: { enabled: boolean; start: string; end: string; timezone: string; policy: QuietHoursPolicy };
  /** Empty uses the default threshold; "0" never auto-pauses. */
  autoPauseAfterFailures: string;
  /** Empty means unlimited. */
  maxRunsPerDay: string;
  /** Optional per-run USD spending cap; empty means unlimited. */
  maxBudgetUsd: string;
}

export type BotGuardrailsField = "start" | "end" | "timezone" | "autoPauseAfterFailures" | "maxRunsPerDay" | "maxBudgetUsd";
export type BotGuardrailsFieldErrors = Partial<Record<BotGuardrailsField, string>>;

/** `guardrails` is undefined when every setting is at its default, so the saved bot omits the block. */
export type BotGuardrailsDraftResult =
  | { ok: true; guardrails: BotGuardrails | undefined }
  | { ok: false; errors: BotGuardrailsFieldErrors };

export interface BotGuardrailsFieldsProps {
  guardrails: BotGuardrailsDraft;
  errors: BotGuardrailsFieldErrors;
  disabled: boolean;
  onChange(guardrails: BotGuardrailsDraft): void;
}
