import { botGuardrailsSchema, DEFAULT_AUTO_PAUSE_FAILURES, effectiveAutoPauseThreshold, MAX_AUTO_PAUSE_FAILURES, MAX_BUDGET_USD, MAX_RUNS_PER_DAY } from "@shared/bots/guardrails";
import type { BotGuardrails } from "@shared/types/bots/guardrails.types";
import type { BotGuardrailsDraft, BotGuardrailsDraftResult, BotGuardrailsField, BotGuardrailsFieldErrors } from "@/components/app/types/botGuardrails.types";

const DEFAULT_QUIET_START = "22:00";
const DEFAULT_QUIET_END = "08:00";
const WHOLE_NUMBER = /^\d+$/;
const POSITIVE_DECIMAL = /^\d+(?:\.\d{1,4})?$/;

/** Opens a bot's guardrails for editing; quiet hours default to an overnight window in `timezone`, deferred to its end. */
export function botGuardrailsDraft(guardrails: BotGuardrails | undefined, timezone: string): BotGuardrailsDraft {
  return {
    quietHours: guardrails?.quietHours
      ? { ...guardrails.quietHours }
      : { enabled: false, start: DEFAULT_QUIET_START, end: DEFAULT_QUIET_END, timezone, policy: "defer" },
    autoPauseAfterFailures: String(effectiveAutoPauseThreshold(guardrails)),
    maxRunsPerDay: guardrails?.maxRunsPerDay ? String(guardrails.maxRunsPerDay) : "",
    maxBudgetUsd: guardrails?.maxBudgetUsd ? String(guardrails.maxBudgetUsd) : ""
  };
}

function fieldOf(path: readonly PropertyKey[]): BotGuardrailsField | null {
  const [head, leaf] = path;
  if (head === "quietHours") return leaf === "start" || leaf === "end" || leaf === "timezone" ? leaf : null;
  return head === "autoPauseAfterFailures" || head === "maxRunsPerDay" || head === "maxBudgetUsd" ? head : null;
}

/** Validates the draft against the shared schema; defaults (no quiet hours, default auto-pause, unlimited runs) are omitted. */
export function guardrailsFromDraft(draft: BotGuardrailsDraft): BotGuardrailsDraftResult {
  const errors: BotGuardrailsFieldErrors = {};
  const autoPauseText = draft.autoPauseAfterFailures.trim();
  const maxRunsText = draft.maxRunsPerDay.trim();
  const maxBudgetText = draft.maxBudgetUsd.trim();
  if (autoPauseText && (!WHOLE_NUMBER.test(autoPauseText) || Number(autoPauseText) > MAX_AUTO_PAUSE_FAILURES)) {
    errors.autoPauseAfterFailures = `Use a whole number from 0 to ${MAX_AUTO_PAUSE_FAILURES}.`;
  }
  if (maxRunsText && (!WHOLE_NUMBER.test(maxRunsText) || Number(maxRunsText) < 1 || Number(maxRunsText) > MAX_RUNS_PER_DAY)) {
    errors.maxRunsPerDay = `Use a whole number from 1 to ${MAX_RUNS_PER_DAY}, or leave empty for no limit.`;
  }
  if (maxBudgetText && (!POSITIVE_DECIMAL.test(maxBudgetText) || Number(maxBudgetText) <= 0 || Number(maxBudgetText) > MAX_BUDGET_USD)) {
    errors.maxBudgetUsd = `Use an amount greater than $0 up to $${MAX_BUDGET_USD}, or leave empty for no limit.`;
  }
  const autoPause = autoPauseText && !errors.autoPauseAfterFailures ? Number(autoPauseText) : DEFAULT_AUTO_PAUSE_FAILURES;
  const maxRuns = maxRunsText && !errors.maxRunsPerDay ? Number(maxRunsText) : null;
  const maxBudgetUsd = maxBudgetText && !errors.maxBudgetUsd ? Number(maxBudgetText) : null;
  const { quietHours } = draft;
  if (quietHours.enabled && quietHours.start === quietHours.end) errors.end = "End must differ from start.";

  const candidate: BotGuardrails = {
    ...(quietHours.enabled ? { quietHours: { ...quietHours, timezone: quietHours.timezone.trim() } } : {}),
    ...(autoPause !== DEFAULT_AUTO_PAUSE_FAILURES ? { autoPauseAfterFailures: autoPause } : {}),
    ...(maxRuns !== null ? { maxRunsPerDay: maxRuns } : {}),
    ...(maxBudgetUsd !== null ? { maxBudgetUsd } : {})
  };
  const parsed = botGuardrailsSchema.safeParse(candidate);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = fieldOf(issue.path);
      if (field && !errors[field]) errors[field] = issue.message;
    }
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, guardrails: parsed.success && Object.keys(parsed.data).length ? parsed.data : undefined };
}
