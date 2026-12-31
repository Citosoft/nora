import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { validateRuntimeName } from "@/components/app/logic/remote-access/presentation";
import type { ComputerNameFormProps } from "@/components/app/types/remoteRuntimes.types";

/** Edits the name a computer has on the account, which every device shows. */
export function ComputerNameForm({ name: current, onSave, onClose }: ComputerNameFormProps) {
  const errorId = useId();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.select(); }, []);
  const [name, setName] = useState(current);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const invalid = validateRuntimeName(name);
  const error = invalid ?? failure;
  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (invalid || saving) return;
    if (name.trim() === current) { onClose(); return; }
    setSaving(true);
    setFailure(null);
    try { if (await onSave(name.trim())) { onClose(); return; } }
    catch (cause) { setFailure(readIpcErrorMessage(cause, `${current} could not be renamed.`)); }
    setSaving(false);
  };
  return <form className="flex min-w-0 flex-1 items-start gap-1" onSubmit={(event) => void submit(event)}
    onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); onClose(); } }}>
    <div className="min-w-0 flex-1 space-y-1">
      <Input ref={input} autoFocus className="h-8 text-sm" aria-label={`New name for ${current}`} aria-invalid={error !== null} aria-describedby={error ? errorId : undefined}
        value={name} maxLength={64} disabled={saving} onChange={(event) => { setName(event.target.value); setFailure(null); }} />
      {error && <p id={errorId} role="alert" className="text-xs text-destructive">{error}</p>}
    </div>
    <Button size="sm" className="h-8 px-2.5 text-xs" disabled={invalid !== null || saving}>{saving ? "Saving…" : "Save"}</Button>
    <Button type="button" variant="ghost" size="sm" className="h-8 px-2 text-xs" disabled={saving} onClick={onClose}>Cancel</Button>
  </form>;
}
