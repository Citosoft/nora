import type { ReactNode } from "react";
import type { OrgServerClient } from "@shared/types/org-server/client.types";
import { NoraMark } from "@/components/NoraMark";
import { CreateOrgForm } from "./CreateOrgForm";

export function FirstOrgScreen({ client, accountMenu, onCreated }: { readonly client: OrgServerClient; readonly accountMenu: ReactNode; readonly onCreated: (orgId: string) => void }) {
  return (
    <div className="gate">
      <div className="gate-account">{accountMenu}</div>
      <main className="gate-panel">
        <NoraMark size={40} alt="Nora" />
        <h1>Create your organisation</h1>
        <p>Share bots, workflows and apps with your team, and decide who can use what. To join an existing organisation, open the invite link you were sent.</p>
        <CreateOrgForm client={client} onCreated={onCreated} />
      </main>
    </div>
  );
}
