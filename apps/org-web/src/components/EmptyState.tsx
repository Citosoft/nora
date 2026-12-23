import type { EmptyStateProps } from "@/types/ui.types";

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return <div className="empty"><h2>{title}</h2><p>{description}</p>{action}</div>;
}
