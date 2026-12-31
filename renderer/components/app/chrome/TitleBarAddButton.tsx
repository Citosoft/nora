import { forwardRef } from "react";
import { Plus } from "lucide-react";
import type { TitleBarAddButtonProps } from "@/components/app/types/titleBarTabStrip.types";
import { Button } from "@/components/ui/button";

/** The "+" that follows the tabs in the title bar. */
export const TitleBarAddButton = forwardRef<HTMLButtonElement, TitleBarAddButtonProps>(function TitleBarAddButton(props, ref) {
  return <Button ref={ref} variant="ghost" size="icon" className="app-no-drag size-8 shrink-0 rounded-md text-muted-foreground hover:bg-muted hover:text-foreground" {...props}>
    <Plus className="size-4" aria-hidden="true" />
  </Button>;
});
