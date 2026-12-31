import { useThreadPreferences } from "@/components/app/hooks/useThreadPreferences";
import { Select } from "@/components/ui/select";
import { SettingRow } from "../settingsUi";

export function ChatActivitySettings() {
  const { preferences, save, busy, error } = useThreadPreferences();
  return <section aria-labelledby="bots-activity" className="space-y-3">
    <h2 id="bots-activity" className="text-sm font-medium">Chat activity</h2>
    <SettingRow title="Hide older chat activity" description="Tuck older entries in a bot or group chat’s Activity list behind a link that shows them again. Nothing is deleted. To clear entries for good, use Clear activity in the chat’s Work sidebar."
      control={<Select aria-label="Hide older chat activity" value={preferences.hideActivityAfterDays ?? "never"} disabled={busy}
        onChange={(event) => void save({ hideActivityAfterDays: event.target.value === "never" ? null : Number(event.target.value) })}>
        <option value="never">Never</option>{[1, 7, 14, 30, 90].map((days) => <option key={days} value={days}>After {days} {days === 1 ? "day" : "days"}</option>)}
      </Select>} />
    {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
  </section>;
}
