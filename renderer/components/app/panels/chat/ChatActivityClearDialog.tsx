import { useEffect, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import type { ChatActivityClearDialogProps } from "@/components/app/types/chatActivity.types";

const day = (time: string): string => new Date(time).toLocaleDateString([], { year: "numeric", month: "short", day: "numeric" });

/** States exactly what a clear removes and keeps before the user commits to it. */
export function ChatActivityClearDialog({ scope, onCancel, onConfirm }: ChatActivityClearDialogProps) {
  const [clearing, setClearing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (scope) { setClearing(false); setError(null); } }, [scope]);
  if (!scope) return null;
  const from = day(scope.oldest);
  const to = day(scope.newest);
  const confirm = (): void => {
    setClearing(true); setError(null);
    void onConfirm(scope.newest).catch((cause: unknown) => setError(readIpcErrorMessage(cause, "Activity could not be cleared.")))
      .finally(() => setClearing(false));
  };
  return <Dialog open onOpenChange={(next) => { if (!next && !clearing) onCancel(); }}>
    <DialogContent headerTitle="Clear this chat’s activity?">
      <DialogBody className="space-y-2">
        <DialogDescription>
          This permanently clears {scope.count === 1 ? "1 activity entry" : `${scope.count} activity entries`} {from === to ? `from ${from}` : `from ${from} to ${to}`},
          including hidden entries, and any earlier activity in this chat. It can’t be undone.
        </DialogDescription>
        <p className="text-sm text-muted-foreground">Your bots, messages, threads and running work are kept, and so is anything waiting for your answer. Other chats are not affected.</p>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onCancel} disabled={clearing}>Keep activity</Button>
        <Button className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={confirm} disabled={clearing}>
          {clearing && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}Clear activity</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
