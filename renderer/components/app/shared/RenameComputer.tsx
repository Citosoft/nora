import { Button } from "@/components/ui/button";
import { useInlineForm } from "@/components/app/hooks/useInlineForm";
import type { RenameComputerProps } from "@/components/app/types/remoteRuntimes.types";
import { ComputerNameForm } from "./ComputerNameForm";

/** Rename button that turns into the name form in place. */
export function RenameComputer({ name, onRename }: RenameComputerProps) {
  const { form, trigger, open, close } = useInlineForm<"rename">();
  return form
    ? <div className="w-full py-1 pl-2"><ComputerNameForm name={name} onSave={onRename} onClose={close} /></div>
    : <Button ref={trigger} variant="ghost" size="sm" className="h-7 px-2 text-xs" aria-label={`Rename ${name}`} onClick={() => open("rename")}>Rename</Button>;
}
