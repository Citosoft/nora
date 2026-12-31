import { ComputerIcon } from "@/components/app/shared/ComputerIcon";
import type { ComputerChecklistProps } from "@/components/app/types/botList.types";

/** Which computers to list, with a shortcut to look at just one. */
export function ComputerChecklist({ computers, hidden, onChange }: ComputerChecklistProps) {
  const others = (id: string): string[] => computers.flatMap((computer) => computer.id === id ? [] : [computer.id]);
  return <fieldset>
    <legend className="mb-1 flex w-full items-center text-xs text-muted-foreground"><span className="flex-1">Devices</span>
      <button type="button" disabled={!hidden.length} onClick={() => onChange([])}
        className="rounded px-1 text-[11px] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:invisible">Show all</button></legend>
    <ul className="max-h-40 overflow-y-auto">{computers.map(({ id, name, environment, status }) => <li key={id} className="group flex items-center rounded-md hover:bg-foreground/5">
      <label className="flex min-w-0 flex-1 items-center gap-2 px-1 py-1.5 text-xs">
        <input type="checkbox" className="size-3.5 shrink-0 accent-primary" checked={!hidden.includes(id)}
          onChange={(event) => onChange(event.target.checked ? hidden.filter((entry) => entry !== id) : [...hidden, id])} />
        <ComputerIcon environment={environment} className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate">{name}</span>{status && <span className="shrink-0 text-[11px] text-muted-foreground">{status}</span>}
      </label>
      <button type="button" aria-label={`Only ${name}`} onClick={() => onChange(others(id))}
        className="mr-1 rounded px-1 text-[11px] text-muted-foreground opacity-0 hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover:opacity-100">Only</button>
    </li>)}</ul>
  </fieldset>;
}
