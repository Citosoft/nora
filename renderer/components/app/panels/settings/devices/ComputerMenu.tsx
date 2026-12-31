import { MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PopoverMenu } from "@/components/ui/popover-menu";
import type { ComputerMenuProps } from "@/components/app/types/remoteRuntimes.types";

/** The less used actions for a computer in Settings. */
export function ComputerMenu({ name, trigger, children }: ComputerMenuProps) {
  const label = `More actions for ${name}`;
  return <PopoverMenu label={label} trigger={<Button ref={trigger} variant="ghost" size="icon" className="size-8" aria-label={label}>
    <MoreHorizontal className="size-4" aria-hidden="true" /></Button>}>{children}</PopoverMenu>;
}
