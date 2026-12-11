import { PaneVisibilityProvider } from "@/components/app/context/paneVisibilityContext";
import { useOnceVisible } from "@/components/app/hooks/useOnceVisible";
import { usePaneVisible } from "@/components/app/hooks/usePaneVisible";
import { cn } from "@/lib/utils";
import type { SessionTabStackProps, SessionTabPaneProps } from "@/components/app/types/sessionTabStack.types";

/**
 * Single stacking context for session center content. Children are absolutely
 * stacked; each child should be a {@link SessionTabPane} (or equivalent) so
 * switching the active tab only changes visibility — DOM is not torn down.
 */
export function SessionTabStack({ children, className }: SessionTabStackProps) {
  return (
    <div className={cn("relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden", className)}>{children}</div>
  );
}

/**
 * One layer in a {@link SessionTabStack}. Same idea as a classic tab panel:
 * inactive tabs are hidden with CSS, not unmounted, unless the caller releases them with `retained={false}`
 * to bound memory when many tabs are open.
 */
export function SessionTabPane({ visible, children, className, deferMount, retained = true }: SessionTabPaneProps) {
  const parentVisible = usePaneVisible();
  const effectiveVisible = parentVisible && visible;
  const everVisible = useOnceVisible(!deferMount || effectiveVisible);
  const mounted = everVisible && (retained || visible);
  return (
    <div
      role="tabpanel"
      aria-hidden={!visible}
      inert={!visible}
      className={cn(
        "absolute inset-0 flex min-h-0 flex-col overflow-hidden",
        visible ? "z-20 opacity-100 visible" : "pointer-events-none z-10 opacity-0 invisible",
        className
      )}
    >
      {mounted ? (
        <PaneVisibilityProvider visible={effectiveVisible}>{children}</PaneVisibilityProvider>
      ) : null}
    </div>
  );
}
