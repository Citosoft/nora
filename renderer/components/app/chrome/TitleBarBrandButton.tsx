import { NoraGlyph } from "@/components/app/shared/NoraGlyph";
import type { TitleBarBrandButtonProps } from "@/components/app/types/titleBarBrand.types";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Nora title bar mark. In the signed-in shell it acts as an accessible, keyboard-activatable
 * shortcut to the built-in Nora assistant chat while keeping surrounding title bar space draggable.
 */
export function TitleBarBrandButton({ active = false, onOpenAssistantChat }: TitleBarBrandButtonProps) {
  if (!onOpenAssistantChat) {
    return (
      <div className="grid size-8 shrink-0 place-items-center">
        <NoraGlyph className="size-4" />
      </div>
    );
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={onOpenAssistantChat}
      aria-label="Open Nora assistant"
      aria-current={active ? "page" : undefined}
      tooltip="Open Nora assistant"
      className={cn(
        "app-no-drag grid size-8 shrink-0 place-items-center rounded-md transition",
        active
          ? "bg-secondary text-foreground hover:bg-secondary/80"
          : "text-foreground hover:bg-accent/60"
      )}
    >
      <NoraGlyph className="size-4" />
    </Button>
  );
}
