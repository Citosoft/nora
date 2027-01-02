import { ROUTINE_WEEKDAY_NAMES } from "@shared/bots/routines/describe";
import type { RoutineFormFieldsProps } from "@/types/routineEditor.types";
import { ROUTINE_REPEATS } from "@/state/routineForm";
import { ChoiceChips } from "@/components/common/ChoiceChips";
import { TextField } from "@/components/common/TextField";

/** Monday first, as people read a week. */
const weekdays = [1, 2, 3, 4, 5, 6, 0].map((day) => ({ id: String(day), text: (ROUTINE_WEEKDAY_NAMES[day] ?? "").slice(0, 3) }));

/** How often a routine runs, with only the fields that choice needs. */
export function RoutineScheduleFields({ form, onChange }: RoutineFormFieldsProps) {
  return <>
    <ChoiceChips label="Repeats" options={ROUTINE_REPEATS} selectedId={form.kind} onSelect={(id) => {
      const repeat = ROUTINE_REPEATS.find((entry) => entry.id === id);
      if (repeat) onChange({ kind: repeat.id });
    }} />
    {form.kind === "weekly" ? <ChoiceChips label="Day of the week" options={weekdays} selectedId={String(form.weekday)} onSelect={(id) => onChange({ weekday: Number(id) })} /> : null}
    {form.kind === "monthly" ? <TextField label="Day of the month" value={form.day} keyboardType="number-pad" maxLength={2} onChangeText={(day) => onChange({ day })}
      hint="Shorter months without this day are skipped." /> : null}
    {form.kind === "once" ? <TextField label="Date" value={form.date} keyboardType="numbers-and-punctuation" maxLength={10} placeholder="2027-01-31" onChangeText={(date) => onChange({ date })} hint="Year, month, day" /> : null}
    {form.kind === "hourly" ? <TextField label="Minutes past the hour" value={form.minute} keyboardType="number-pad" maxLength={2} onChangeText={(minute) => onChange({ minute })} />
      : <TextField label="Time" value={form.time} keyboardType="numbers-and-punctuation" maxLength={8} placeholder="09:00" onChangeText={(time) => onChange({ time })} hint={form.timezone} />}
  </>;
}
