import { useCallback, useEffect, useState } from "react";
import { parseRoute, routePath } from "@/logic/routes";
import type { AdminNavigation, AdminRoute } from "@/types/route.types";

export function useAdminNavigation(): AdminNavigation {
  const [route, setRoute] = useState<AdminRoute>(() => parseRoute(window.location.pathname));
  useEffect(() => {
    const onPopState = (): void => setRoute(parseRoute(window.location.pathname));
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  const navigate = useCallback((next: AdminRoute) => {
    window.history.pushState(null, "", routePath(next));
    setRoute(next);
  }, []);
  return { route, navigate };
}
