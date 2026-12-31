import { Button } from "@/components/ui/button";
import { useInlineForm } from "@/components/app/hooks/useInlineForm";
import { RemoveComputerForm } from "@/components/app/shared/RemoveComputerForm";
import type { RemoveRemoteComputerProps } from "@/components/app/types/remoteRuntimes.types";

/** Remove button that turns into its confirmation in place. */
export function RemoveRemoteComputer({ runtime }: RemoveRemoteComputerProps) {
  const { form, trigger, open, close } = useInlineForm<"remove">();
  return form
    ? <div className="w-full py-1 pl-2"><RemoveComputerForm runtime={runtime} onClose={close} /></div>
    : <Button ref={trigger} variant="ghost" size="sm" className="h-7 px-2 text-xs" aria-label={`Remove ${runtime.name}`} onClick={() => open("remove")}>Remove…</Button>;
}
