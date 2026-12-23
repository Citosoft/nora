import type { MouseEvent } from "react";
import { routePath } from "@/logic/routes";
import type { RouteLinkProps } from "@/types/ui.types";

/** A real link, so opening in a new tab works; a plain click stays in the page. */
export function RouteLink({ to, navigate, current, className, children }: RouteLinkProps) {
  const onClick = (event: MouseEvent): void => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(to);
  };
  return <a href={routePath(to)} className={className} aria-current={current ? "page" : undefined} onClick={onClick}>{children}</a>;
}
