export interface RadioCardOption<Id extends string> {
  id: Id;
  label: string;
  /** A second line saying what the choice does; omit for compact choices. */
  description?: string;
}

export interface RadioCardGroupProps<Id extends string> {
  /** Names the group for assistive tech and ties the radios together. */
  legend: string;
  options: readonly RadioCardOption<Id>[];
  value: Id;
  disabled?: boolean;
  /** Tailwind grid-columns class; defaults to three columns. */
  columnsClassName?: string;
  onChange(id: Id): void;
}
