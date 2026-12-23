import { organizationInitials } from "@shared/org-server/memberPresentation";

/** Decorative: the full name is always beside it. */
export function Initials({ name, shape }: { readonly name: string; readonly shape: "person" | "org" }) {
  return <span className={`initials ${shape}`} aria-hidden="true">{organizationInitials(name)}</span>;
}
