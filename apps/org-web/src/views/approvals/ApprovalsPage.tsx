import { useState } from "react";
import type { ApprovalListScope } from "@shared/types/org-server/approvals.types";
import { PageHeader } from "@/components/PageHeader";
import type { OrgPageProps } from "@/types/org.types";
import { ApprovalDetail } from "./ApprovalDetail";
import { ApprovalList } from "./ApprovalList";

const SCOPES: ReadonlyArray<{ readonly value: ApprovalListScope; readonly label: string }> = [{ value: "for-me", label: "For you" }, { value: "mine", label: "Requested by you" }];

export function ApprovalsPage({ client, detail, itemId, navigate }: OrgPageProps) {
  const [scope, setScope] = useState<ApprovalListScope>("for-me");
  if (itemId) return <ApprovalDetail key={itemId} client={client} detail={detail} approvalId={itemId} navigate={navigate} />;
  return (
    <>
      <PageHeader title="Approvals" description="Workflows and connected apps wait here until someone answers. Only the requester and their approvers can see a request."
        actions={
          <fieldset className="segmented">
            <legend className="visually-hidden">Which approvals</legend>
            {SCOPES.map(({ value, label }) => <label key={value}><input type="radio" name="approval-scope" checked={scope === value} onChange={() => setScope(value)} />{label}</label>)}
          </fieldset>
        } />
      <ApprovalList key={scope} scope={scope} client={client} detail={detail} navigate={navigate} />
    </>
  );
}
