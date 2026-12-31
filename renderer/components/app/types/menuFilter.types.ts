export interface MenuFilter<Id extends string> { id: Id; label: string; count: number; }
export interface MenuFilterTabsProps<Id extends string> { label: string; filters: readonly MenuFilter<Id>[]; selected: Id; onSelect(id: Id): void; }
/** The parts of a key press that decide whether it switches filter. */
export interface MenuFilterKey { key: string; shiftKey: boolean; altKey: boolean; ctrlKey: boolean; metaKey: boolean; }
