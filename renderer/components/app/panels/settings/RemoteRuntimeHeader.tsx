import { useState } from "react";
import { Laptop, MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PopoverMenu, PopoverMenuItem } from "@/components/ui/popover-menu";
import { useInlineForm } from "@/components/app/hooks/useInlineForm";
import { settingAnchorAttributes } from "@/components/app/logic/settingsSearch";
import { ComputerNameForm } from "@/components/app/shared/ComputerNameForm";
import type { RemoteAccessControls } from "@/components/app/types/remoteAccess.types";
import { settingRevealHighlightClassName } from "./settingsUi";
import { RemoteResetDialog } from "./RemoteResetDialog";

/** This computer's runtime name, with rename and reset-connection actions in an overflow menu. */
export function RemoteRuntimeHeader({ controls }: { controls: RemoteAccessControls }) {
  const { form, trigger, open, close } = useInlineForm<"rename">();
  const [resetOpen, setResetOpen] = useState(false);
  const view = controls.view;
  const runtimeName = view?.runtime?.name ?? "This computer";
  return <div {...settingAnchorAttributes("Runtime name")} className={`flex min-h-12 items-center justify-between gap-3 rounded-lg px-1 ${settingRevealHighlightClassName}`}>
    {form ? <ComputerNameForm name={runtimeName} onSave={(name) => controls.request({ kind: "rename", name })} onClose={close} /> : <div className="flex min-w-0 items-center gap-3 text-foreground">
      <Laptop className="size-5 shrink-0" aria-hidden="true" />
      <h2 className="truncate text-xl font-semibold" title="The name shown when you choose this computer on another device.">{runtimeName}</h2>
    </div>}
    {view?.runtime || view?.enabled ? <div {...settingAnchorAttributes("Reset connection")}>
      <PopoverMenu label="Remote access actions" trigger={<Button ref={trigger} variant="ghost" size="icon" aria-label="Remote access actions" disabled={controls.pending}><MoreHorizontal className="size-4" aria-hidden="true" /></Button>}>
        {view.runtime ? <PopoverMenuItem onSelect={() => open("rename")}>Rename computer</PopoverMenuItem> : null}
        {view.enabled ? <PopoverMenuItem destructive onSelect={() => setResetOpen(true)}>Reset connection</PopoverMenuItem> : null}
      </PopoverMenu>
    </div> : null}
    <RemoteResetDialog controls={controls} open={resetOpen} onOpenChange={setResetOpen} />
  </div>;
}
