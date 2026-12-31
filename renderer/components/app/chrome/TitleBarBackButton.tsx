import { ArrowLeft } from "lucide-react";
import { createPortal } from "react-dom";
import { useTitleBarLayout } from "@/components/app/hooks/useTitleBarLayout";
import { KeybindingTooltip } from "@/components/app/shared/KeybindingTooltip";
import type { UseActiveTabStripCommandsArgs } from "@/components/app/types/titleBarTabStrip.types";
import { Button } from "@/components/ui/button";

export function TitleBarBackButton({ navigateBack }: Pick<UseActiveTabStripCommandsArgs, "navigateBack">) {
  const slot = useTitleBarLayout()?.backSlot;
  return slot ? createPortal(
    <Button type="button" variant="ghost" size="icon" aria-label="Back"
      className="app-no-drag size-8 hover:bg-accent/60"
      disabled={!navigateBack} onClick={navigateBack ?? undefined}
      tooltip={<KeybindingTooltip label="Back" commandId="navigate-back" />}>
      <ArrowLeft className="size-4" />
    </Button>,
    slot
  ) : null;
}
