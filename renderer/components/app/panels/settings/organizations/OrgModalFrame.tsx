import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { OrgModalFrameProps } from "@/components/app/types/organizations.types";

/**
 * Radix modal frame stacked above SettingsDialog (z-[9000]). Uses `@radix-ui/react-dialog` so focus trapping,
 * Escape dismissal and pointer events stay interactive inside Settings as well as from the main shell.
 */
export function OrgModalFrame({
  open,
  title,
  eyebrow,
  description,
  icon: Icon,
  busy = false,
  widthClassName = "w-[min(34rem,calc(100vw-2rem))]",
  onClose,
  children
}: OrgModalFrameProps) {
  const handleClose = (): void => {
    if (!busy) onClose();
  };

  return (
    <Dialog.Root open={open} onOpenChange={(next) => { if (!next) handleClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="glass-modal-overlay fixed inset-0 z-[30000] bg-background/80" />
        <Dialog.Content
          aria-describedby={description ? undefined : undefined}
          className={cn(
            "glass-modal-surface fixed left-1/2 top-1/2 z-[30001] flex max-h-[calc(100dvh-3rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl border border-border bg-card text-foreground shadow-panel focus:outline-none",
            widthClassName
          )}
        >
          <header className="flex shrink-0 items-start justify-between gap-4 border-b border-border/70 px-6 py-5">
            <div className="flex min-w-0 items-start gap-3.5">
              {Icon ? (
                <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-muted/40 text-foreground">
                  <Icon className="size-4" aria-hidden="true" />
                </div>
              ) : null}
              <div className="min-w-0">
                {eyebrow ? (
                  <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    {eyebrow}
                  </div>
                ) : null}
                <Dialog.Title className="truncate text-base font-semibold tracking-tight text-foreground">
                  {title}
                </Dialog.Title>
                {description ? (
                  <Dialog.Description className="mt-1 text-xs leading-5 text-muted-foreground">
                    {description}
                  </Dialog.Description>
                ) : (
                  <Dialog.Description className="sr-only">{title}</Dialog.Description>
                )}
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 shrink-0 text-muted-foreground hover:text-foreground"
              disabled={busy}
              aria-label="Close dialog"
              onClick={handleClose}
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          </header>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
