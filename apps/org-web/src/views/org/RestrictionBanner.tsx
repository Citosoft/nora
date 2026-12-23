import { TriangleAlert } from "lucide-react";
import { RouteLink } from "@/components/RouteLink";
import { restrictionNotice } from "@/logic/restriction";
import type { OrgPageProps } from "@/types/org.types";

export function RestrictionBanner({ detail, navigate }: Pick<OrgPageProps, "detail" | "navigate">) {
  const notice = restrictionNotice(detail);
  if (notice === null) return null;
  return (
    <div className="restriction" role="status">
      <TriangleAlert size={18} aria-hidden="true" />
      <p><strong>{notice.title}.</strong> {notice.detail}</p>
      {notice.owner && <RouteLink to={{ kind: "org", orgId: detail.org.id, page: "billing" }} navigate={navigate} className="button">Go to billing</RouteLink>}
    </div>
  );
}
