import { useMemo } from "react";
import { useApps } from "@/components/app/hooks/useApps";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { Button } from "@/components/ui/button";

const RECENT_APPS = 5;

/** The apps Nora built for this user, newest first; opening one switches to Apps mode on it. */
export function MyAppsSection({ onOpenApp }: { onOpenApp(appId: string): void }) {
  const navigation = useWorkspaceNavigation();
  const { apps, error } = useApps();
  const recent = useMemo(() => [...(apps ?? [])].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, RECENT_APPS), [apps]);
  return <section aria-labelledby="work-home-apps" className="space-y-2 border-t pt-4">
    <h2 id="work-home-apps" className="font-semibold">My apps</h2>
    {error && <p role="alert" className="text-sm">{error}</p>}
    {recent.map((app) => <Button variant="ghost" key={app.id} className="w-full justify-start" onClick={() => onOpenApp(app.id)}><span className="truncate">{app.name}</span></Button>)}
    {!recent.length && <Button variant="outline" onClick={() => navigation.selectSidebarMode("apps")}>Explore apps</Button>}
  </section>;
}
