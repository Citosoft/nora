import type { ReactNode } from "react";
import type { OrgServerClient } from "@shared/types/org-server/client.types";
import noraMark from "@/assets/noraMark.svg";
import { CreateOrgForm } from "./CreateOrgForm";

export function FirstOrgScreen({ client, accountMenu, onCreated }: { readonly client: OrgServerClient; readonly accountMenu: ReactNode; readonly onCreated: (orgId: string) => void }) {
  return (
    <div className="gate">
      <div className="gate-account">{accountMenu}</div>
      <main className="gate-panel">
        <img src={noraMark} alt="Nora" width={40} height={40} />
        <h1>Create your organisation</h1>
        <p>Share bots, workflows and apps with your team, and decide who can use what. To join an existing organisation, open the invite link you were sent.</p>
        <CreateOrgForm client={client} onCreated={onCreated} />
      </main>
    </div>
  );
}
