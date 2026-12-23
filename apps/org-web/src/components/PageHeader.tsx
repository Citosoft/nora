import { ChevronLeft } from "lucide-react";
import type { PageHeaderProps } from "@/types/ui.types";
import { RouteLink } from "./RouteLink";

export function PageHeader({ title, description, actions, back }: PageHeaderProps) {
  return (
    <header className="page-header">
      <div>
        {back && <RouteLink to={back.to} navigate={back.navigate} className="back-link"><ChevronLeft size={15} aria-hidden="true" />{back.label}</RouteLink>}
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}
