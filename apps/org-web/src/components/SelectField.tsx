import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import type { SelectFieldProps } from "@/types/ui.types";

export function SelectField<V extends string>({ label, value, options, onChange, disabled = false, variant = "field" }: SelectFieldProps<V>) {
  const choose = (next: string): void => { const option = options.find((entry) => entry.value === next); if (option) onChange(option.value); };
  return (
    <Select.Root value={value} onValueChange={choose} disabled={disabled}>
      <Select.Trigger className={`select ${variant}`} aria-label={label}>
        <Select.Value>{options.find((option) => option.value === value)?.label}</Select.Value>
        <Select.Icon><ChevronDown size={14} aria-hidden="true" /></Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content className="popup" position="popper" sideOffset={4} collisionPadding={8}>
          <Select.Viewport>
            {options.map((option) => (
              <Select.Item key={option.value} value={option.value} className="popup-item">
                <span className="popup-check"><Select.ItemIndicator><Check size={14} aria-hidden="true" /></Select.ItemIndicator></span>
                <span>
                  <Select.ItemText>{option.label}</Select.ItemText>
                  {option.description && <small>{option.description}</small>}
                </span>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
