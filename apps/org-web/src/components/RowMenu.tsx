import * as Menu from "@radix-ui/react-dropdown-menu";
import { Ellipsis } from "lucide-react";
import type { RowMenuProps } from "@/types/ui.types";

/** The actions for one table row, behind a single button so rows stay quiet. */
export function RowMenu({ label, disabled, items }: RowMenuProps) {
  return (
    <Menu.Root>
      <Menu.Trigger className="icon-button" aria-label={label} disabled={disabled}><Ellipsis size={16} aria-hidden="true" /></Menu.Trigger>
      <Menu.Portal>
        <Menu.Content className="popup" align="end" sideOffset={4} collisionPadding={8}>
          {items.map((item) => <Menu.Item key={item.label} className={item.danger ? "popup-item danger" : "popup-item"} onSelect={item.onSelect}>{item.label}</Menu.Item>)}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
