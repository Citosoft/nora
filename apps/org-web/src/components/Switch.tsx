import type { SwitchProps } from "@/types/ui.types";

export function Switch({ label, checked, disabled = false, onChange }: SwitchProps) {
  return <label className="switch"><input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} /><i aria-hidden="true" />{label}</label>;
}
