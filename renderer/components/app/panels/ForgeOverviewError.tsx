import type { ForgeOverviewErrorProps } from "@/components/app/types/component.types";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { FORGE_PROVIDER_LABELS } from "@shared/forgeProvider";

const LAYOUT_CLASSES = {
  sidebar: { container: "mx-4 mb-2 rounded-md px-3 py-2", message: "text-xs", actions: "mt-2 gap-1.5", button: "h-6 px-2 text-[11px]" },
  page: { container: "mx-4 my-4 rounded-lg p-5 sm:mx-6", message: "text-sm", actions: "mt-4 gap-2", button: undefined }
} as const;

/** Short forge loading failure, with a way to reconnect the account that failed. */
export function ForgeOverviewError({
  message,
  reconnectProvider,
  isLoading,
  layout,
  onRetry,
  onReconnect,
  onOpenIntegrations
}: ForgeOverviewErrorProps) {
  const classes = LAYOUT_CLASSES[layout];
  return (
    <div role="alert" className={cn("border border-destructive/30 bg-destructive/5", classes.container)}>
      <p className={cn("text-destructive", classes.message)}>{message}</p>
      <div className={cn("flex flex-wrap", classes.actions)}>
        {reconnectProvider ? (
          <Button type="button" size="sm" variant="outline" className={classes.button} onClick={() => onReconnect(reconnectProvider)}>
            Reconnect {FORGE_PROVIDER_LABELS[reconnectProvider]}
          </Button>
        ) : onOpenIntegrations ? (
          <Button type="button" size="sm" variant="outline" className={classes.button} onClick={onOpenIntegrations}>
            Check integrations
          </Button>
        ) : null}
        <Button type="button" size="sm" variant="ghost" className={classes.button} disabled={isLoading} onClick={onRetry}>
          Try again
        </Button>
      </div>
    </div>
  );
}
