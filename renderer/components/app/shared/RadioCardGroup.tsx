import { useId } from "react";
import { cn } from "@/lib/utils";
import type { RadioCardGroupProps } from "@/components/app/types/radioCardGroup.types";

/** A row of bordered radio choices, each with an optional description; the routine and workflow editors share it. */
export function RadioCardGroup<Id extends string>({ legend, options, value, disabled, columnsClassName = "grid-cols-3", onChange }: RadioCardGroupProps<Id>) {
  const name = useId();
  return <fieldset className="grid gap-2" disabled={disabled}>
    <legend className="sr-only">{legend}</legend>
    <div className={cn("grid gap-2", columnsClassName)}>
      {options.map((option) => <label key={option.id}
        className={cn("flex cursor-pointer items-start gap-2 rounded-md border px-3 py-2 text-sm focus-within:ring-2 focus-within:ring-ring", value === option.id ? "border-primary bg-primary/5" : "hover:bg-muted/60")}>
        <input type="radio" name={name} className="mt-1" checked={value === option.id} onChange={() => onChange(option.id)} />
        <span><span className="block font-medium">{option.label}</span>
          {option.description && <span className="block text-xs text-muted-foreground">{option.description}</span>}</span>
      </label>)}
    </div>
  </fieldset>;
}
