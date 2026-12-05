import { useId } from "react";
import type { ReactNode } from "react";
import { MAX_AUTO_PAUSE_FAILURES, MAX_BUDGET_USD, MAX_RUNS_PER_DAY, QUIET_HOURS_POLICIES } from "@shared/bots/guardrails";
import type { QuietHoursPolicy } from "@shared/types/bots/guardrails.types";
import { QUIET_HOURS_POLICY_LABELS } from "@/components/app/constants/botGuardrailLabels";
import type { BotGuardrailsDraft, BotGuardrailsField, BotGuardrailsFieldsProps } from "@/components/app/types/botGuardrails.types";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

const TIMEZONES = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];

function isQuietHoursPolicy(value: string): value is QuietHoursPolicy {
  return QUIET_HOURS_POLICIES.some((policy) => policy === value);
}

/** Routine-only limits: quiet hours, auto-pause after repeated failures, and a daily run ceiling. */
export function BotGuardrailsFields({ guardrails, errors, disabled, onChange }: BotGuardrailsFieldsProps) {
  const baseId = useId();
  const quiet = guardrails.quietHours;
  const quietLocked = disabled || !quiet.enabled;
  const setQuiet = (patch: Partial<BotGuardrailsDraft["quietHours"]>): void => onChange({ ...guardrails, quietHours: { ...quiet, ...patch } });
  const errorId = (field: BotGuardrailsField): string => `${baseId}-${field}-error`;
  const invalid = (field: BotGuardrailsField) => errors[field] ? { "aria-invalid": true, "aria-describedby": errorId(field) } : {};
  const fieldError = (field: BotGuardrailsField): ReactNode => errors[field]
    ? <span id={errorId(field)} role="alert" className="block text-xs text-destructive">{errors[field]}</span> : null;

  return <div className="space-y-4">
    <div>
      <h4 className="text-sm font-medium">Routine guardrails</h4>
      <p className="mt-0.5 text-xs text-muted-foreground">Limits for this bot’s scheduled routines and heartbeats. Direct chats are not affected.</p>
    </div>

    <div className="space-y-3 rounded-md border p-3">
      <label className="flex cursor-pointer items-start gap-2.5 text-xs">
        <input type="checkbox" className="mt-0.5" disabled={disabled} checked={quiet.enabled}
          onChange={(event) => setQuiet({ enabled: event.target.checked })} />
        <span>
          <span className="block font-medium text-foreground">Quiet hours</span>
          <span className="mt-0.5 block text-muted-foreground">Hold routines back during a daily window, such as overnight.</span>
        </span>
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1 text-xs"><span className="font-medium text-muted-foreground">Starts</span>
          <Input type="time" value={quiet.start} disabled={quietLocked} required={quiet.enabled} {...invalid("start")}
            onChange={(event) => setQuiet({ start: event.target.value })} />
          {fieldError("start")}</label>
        <label className="block space-y-1 text-xs"><span className="font-medium text-muted-foreground">Ends</span>
          <Input type="time" value={quiet.end} disabled={quietLocked} required={quiet.enabled} {...invalid("end")}
            onChange={(event) => setQuiet({ end: event.target.value })} />
          {fieldError("end")}</label>
        <label className="block space-y-1 text-xs"><span className="font-medium text-muted-foreground">Timezone</span>
          <Input value={quiet.timezone} list={`${baseId}-timezones`} spellCheck={false} disabled={quietLocked} {...invalid("timezone")}
            onChange={(event) => setQuiet({ timezone: event.target.value })} />
          <datalist id={`${baseId}-timezones`}>{TIMEZONES.map((zone) => <option key={zone} value={zone} />)}</datalist>
          {fieldError("timezone")}</label>
        <div className="space-y-1 text-xs"><span className="block font-medium text-muted-foreground">During quiet hours</span>
          <Select aria-label="During quiet hours" className="w-full" value={quiet.policy} disabled={quietLocked}
            onChange={(event) => { if (isQuietHoursPolicy(event.target.value)) setQuiet({ policy: event.target.value }); }}>
            {QUIET_HOURS_POLICIES.map((policy) => <option key={policy} value={policy}>{QUIET_HOURS_POLICY_LABELS[policy]}</option>)}
          </Select></div>
      </div>
    </div>

    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block space-y-1 text-xs"><span className="font-medium text-foreground">Auto-pause after consecutive failures</span>
        <Input type="number" inputMode="numeric" min={0} max={MAX_AUTO_PAUSE_FAILURES} step={1} value={guardrails.autoPauseAfterFailures}
          disabled={disabled} {...invalid("autoPauseAfterFailures")}
          onChange={(event) => onChange({ ...guardrails, autoPauseAfterFailures: event.target.value })} />
        <span className="block text-muted-foreground">Pauses a routine that keeps failing. 0 never pauses.</span>
        {fieldError("autoPauseAfterFailures")}</label>
      <label className="block space-y-1 text-xs"><span className="font-medium text-foreground">Max routine runs per day</span>
        <Input type="number" inputMode="numeric" min={1} max={MAX_RUNS_PER_DAY} step={1} value={guardrails.maxRunsPerDay} placeholder="Unlimited"
          disabled={disabled} {...invalid("maxRunsPerDay")}
          onChange={(event) => onChange({ ...guardrails, maxRunsPerDay: event.target.value })} />
        <span className="block text-muted-foreground">Across all of this bot’s routines. Leave empty for no limit.</span>
        {fieldError("maxRunsPerDay")}</label>
      <label className="block space-y-1 text-xs sm:col-span-2"><span className="font-medium text-foreground">Max budget (USD)</span>
        <Input type="number" inputMode="decimal" min={0.01} max={MAX_BUDGET_USD} step="0.01" value={guardrails.maxBudgetUsd} placeholder="Unlimited"
          disabled={disabled} {...invalid("maxBudgetUsd")}
          onChange={(event) => onChange({ ...guardrails, maxBudgetUsd: event.target.value })} />
        <span className="block text-muted-foreground">Optional per-run spending cap for providers that support it (such as Claude). Leave empty for no limit.</span>
        {fieldError("maxBudgetUsd")}</label>
    </div>
  </div>;
}
