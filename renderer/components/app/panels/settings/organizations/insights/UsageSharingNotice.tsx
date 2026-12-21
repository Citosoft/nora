import { Eye, EyeOff } from "lucide-react";
import { USAGE_PRIVATE_FIELDS, USAGE_SHARED_FIELDS } from "@/components/app/logic/organizations/usageInsights";
import type { UsageMemberView } from "@shared/types/org-server/policies.types";

/** Tells every member exactly what their Nora sends to the org, what it never sends, and who can see it by name. */
export function UsageSharingNotice({ orgName, memberView }: { orgName: string; memberView: UsageMemberView }) {
  return (
    <section aria-label={`What ${orgName} receives`} className="rounded-xl border border-border/70 bg-card px-4 py-3 text-sm">
      <h4 className="font-medium text-foreground">What {orgName} receives from your Nora</h4>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">
        While you're in {orgName}, Nora sends a short record of each finished AI turn.{" "}
        {memberView === "named"
          ? "Owners and admins can see your usage by name."
          : "Owners and admins see team totals only, not your usage by name."}{" "}
        You always see your own.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-foreground"><Eye className="size-3.5" aria-hidden="true" />Sent</div>
          <ul className="list-disc space-y-0.5 pl-4 text-xs leading-5 text-muted-foreground">
            {USAGE_SHARED_FIELDS.map((field) => <li key={field}>{field}</li>)}
          </ul>
        </div>
        <div>
          <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-foreground"><EyeOff className="size-3.5" aria-hidden="true" />Never sent</div>
          <ul className="list-disc space-y-0.5 pl-4 text-xs leading-5 text-muted-foreground">
            {USAGE_PRIVATE_FIELDS.map((field) => <li key={field}>{field}</li>)}
          </ul>
        </div>
      </div>
    </section>
  );
}
