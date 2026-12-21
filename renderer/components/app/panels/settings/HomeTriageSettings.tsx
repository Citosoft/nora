import { HOME_TRIAGE_SETTING } from "@/components/app/constants/homeTriage";
import { DEFAULT_TRIAGE_LIMITS, MAX_DAILY_REVIEWS, MAX_REVIEW_ITEMS, REVIEW_INTERVALS } from "@shared/focus/limits";
import { MAIL_URLS } from "@shared/connectors/mail";
import { mailSource } from "@shared/focus/mail";
import { useNoraConnectors } from "@/components/app/hooks/useNoraConnectors";
import { useSettingsRuntime } from "@/components/app/hooks/useSettingsRuntime";
import { reviewIntervalLabel } from "@/components/app/logic/workspace-home/reviewTiming";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { SettingsCard, SettingsCardRow, SettingsSwitch } from "./settingsUi";

const fields = [
  { key: "batchSize", label: "Items per review", choices: Array.from({ length: MAX_REVIEW_ITEMS }, (_, i) => i + 1) },
  { key: "dailyReviews", label: "Reviews per 24 hours", choices: Array.from({ length: MAX_DAILY_REVIEWS }, (_, i) => i + 1) },
  { key: "intervalMinutes", label: "Minimum interval", choices: REVIEW_INTERVALS }
] as const;

export function HomeTriageSettings() {
  const { appSettings: { ai }, updateAiSimpleTaskSettings } = useSettingsRuntime();
  const { connectors, loadError } = useNoraConnectors();
  const limits = ai.homeTriageLimits;
  const custom = fields.some(({ key }) => limits[key] !== DEFAULT_TRIAGE_LIMITS[key]);
  const accounts = connectors?.map((connector) => {
    const source = connector.enabled && mailSource(connector, ai.homeMailSources);
    if (!source && connector.enabled && connector.url === MAIL_URLS.fastmail && connector.status === "connected") {
      return <p key={connector.id} className="text-sm text-muted-foreground">
        Fastmail didn’t offer a compatible inbox search. In Settings → MCP Servers, add IMAP and choose Fastmail for Home triage.
      </p>;
    }
    if (!source) return null;
    const { id, name } = connector;
    return (
      <label key={id} className="flex cursor-pointer items-center justify-between gap-4 rounded-md border px-3 py-2 hover:bg-muted/40">
        <span className="min-w-0 text-sm [overflow-wrap:anywhere]">{name}</span>
        <SettingsSwitch accessibleName={`Review email from ${name}`} checked={source.selected}
          onChange={(checked) => updateAiSimpleTaskSettings({ homeMailSources: { ...ai.homeMailSources, [id]: checked } })} />
      </label>
    );
  }).filter(Boolean);

  return (
    <div className="mt-5">
      <SettingsCard label="Home triage">
        <SettingsCardRow
          title={HOME_TRIAGE_SETTING.title}
          description="While Home is open, your Simple AI Tasks model suggests next steps from selected emails, threads, Inbox items, approvals, alerts, tasks and today’s schedule."
          control={<SettingsSwitch accessibleName="Home triage" checked={ai.homeTriageEnabled}
            onChange={(homeTriageEnabled) => updateAiSimpleTaskSettings({ homeTriageEnabled })} />}
        />
        <section aria-label="Email connections" className="space-y-2 px-5 py-4">
          <div className="text-sm font-medium">Email connections</div>
          {loadError && <p role="status" className="text-sm text-destructive">{loadError}</p>}
          {!loadError && !accounts && <p role="status" className="text-sm text-muted-foreground">Loading email connections…</p>}
          {!loadError && accounts?.length === 0 && (
            <p className="text-sm text-muted-foreground">Add a compatible email connector in Settings → MCP Servers.</p>
          )}
          {accounts}
        </section>
        <section aria-label="Review limits" className="space-y-3 px-5 py-4">
          <div>
            <div className="text-sm font-medium">Review limits</div>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Nora counts attempts across all sources over the past 24 hours. Larger or more frequent reviews can increase provider costs.
            </p>
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-4">
            {fields.map(({ key, label, choices }) => (
              <label key={key} className="flex min-w-0 flex-col justify-end gap-1.5 text-sm">
                {label}
                <Select aria-label={label} value={limits[key]}
                  onChange={(event) => updateAiSimpleTaskSettings({ homeTriageLimits: { ...limits, [key]: Number(event.target.value) } })}>
                  {choices.map((value) => <option key={value} value={value}>{key === "intervalMinutes" ? reviewIntervalLabel(value) : value}</option>)}
                </Select>
              </label>
            ))}
          </div>
          {custom && <Button type="button" size="sm" variant="ghost" onClick={() => updateAiSimpleTaskSettings({ homeTriageLimits: DEFAULT_TRIAGE_LIMITS })}>Restore default limits</Button>}
        </section>
      </SettingsCard>
    </div>
  );
}
