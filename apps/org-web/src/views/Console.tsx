import { useCallback, useEffect, useState } from "react";
import { orgServerFailure } from "@shared/org-server/clientErrors";
import { roleAllows } from "@shared/org-server/roles";
import { LoadFailure } from "@/components/LoadFailure";
import { ToastProvider } from "@/context/toasts";
import { useAdminNavigation } from "@/hooks/useAdminNavigation";
import { useLoad } from "@/hooks/useLoad";
import { preferredOrg, rememberOrg } from "@/logic/lastOrg";
import { PAGE_LABELS, pagesFor } from "@/logic/orgPages";
import type { ConsoleProps } from "@/types/org.types";
import { CreateOrgDialog } from "./CreateOrgDialog";
import { FirstOrgScreen } from "./FirstOrgScreen";
import { JoinScreen } from "./JoinScreen";
import { OrgView } from "./org/OrgView";
import { PlusScreen } from "./plus/PlusScreen";
import { Sidebar } from "./Sidebar";

const failureMessage = (error: unknown): string => orgServerFailure(error, "Your organisations could not be loaded.").message;

/** The signed-in console: which organisation is open, and the frame around its pages. */
export function Console({ client, serverName, billing, accountMenu }: ConsoleProps) {
  const { route, navigate } = useAdminNavigation();
  const load = useCallback((signal: AbortSignal) => client.run({ kind: "list-orgs" }, signal), [client]);
  const { state, reload, reloading } = useLoad(load, failureMessage);
  const [creating, setCreating] = useState(false);

  const orgs = state.status === "ready" ? state.value.orgs : [];
  const current = route.kind === "org" ? orgs.find((org) => org.id === route.orgId) ?? null : preferredOrg(orgs);
  const pages = current ? pagesFor((permission) => roleAllows(current.role, permission), billing) : [];
  const joining = route.kind === "join";
  const plus = route.kind === "plus";
  const requested = route.kind === "org" ? route.page : "members";
  const page = pages.includes(requested) ? requested : "members";
  const currentId = current?.id;
  const currentName = current?.name;

  useEffect(() => { if (currentId) rememberOrg(currentId); }, [currentId]);
  useEffect(() => { document.title = plus ? "Nora Plus" : joining ? "Accept invite - Nora" : currentName ? `${PAGE_LABELS[page]} - ${currentName} - Nora` : "Nora organisation admin"; }, [plus, joining, currentName, page]);

  /** Opens an organisation this user has just created or joined. */
  const openNewOrg = useCallback((orgId: string) => {
    setCreating(false);
    reload();
    navigate({ kind: "org", orgId, page: "members" });
  }, [navigate, reload]);
  const goHome = useCallback(() => navigate({ kind: "home" }), [navigate]);
  const onLeft = useCallback(() => { navigate({ kind: "home" }); reload(); }, [navigate, reload]);

  if (plus) return <ToastProvider><PlusScreen client={client} accountMenu={accountMenu} /></ToastProvider>;
  if (joining) return <JoinScreen client={client} accountMenu={accountMenu} onJoined={openNewOrg} onDismiss={goHome} />;
  if (state.status === "loading") return <div className="splash" role="status">Loading your organisations…</div>;
  if (state.status === "failed") return <div className="splash"><LoadFailure message={state.message} onRetry={reload} /></div>;
  if (orgs.length === 0 && !reloading) return <FirstOrgScreen client={client} accountMenu={accountMenu} onCreated={openNewOrg} />;
  // The list does not have it until the reload that followed creating or joining it finishes.
  if (current === null && reloading) return <div className="splash" role="status">Opening your organisation…</div>;
  if (current === null) {
    return (
      <div className="splash">
        <div className="empty">
          <h1>You can’t open this organisation</h1>
          <p>It may have been deleted, or you may no longer be a member.</p>
          <button type="button" className="button primary" onClick={goHome}>Go to your organisations</button>
        </div>
      </div>
    );
  }
  return (
    <ToastProvider>
      <div className="console">
        <Sidebar orgs={orgs} current={current} pages={pages} page={page} serverName={serverName} accountMenu={accountMenu}
          navigate={navigate} onCreateOrg={() => setCreating(true)} />
        <main>
          <OrgView key={current.id} client={client} orgId={current.id} page={page} itemId={route.kind === "org" && route.page === page ? route.itemId ?? null : null} navigate={navigate} onChanged={reload} onLeft={onLeft} />
        </main>
      </div>
      {creating && <CreateOrgDialog client={client} onCreated={openNewOrg} onClose={() => setCreating(false)} />}
    </ToastProvider>
  );
}
