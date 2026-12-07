import { Check, ExternalLink, Mail, Minus } from "lucide-react";
import { noraSystemClient } from "@/components/app/clients/noraSystemClient";
import { formatAppValue } from "@/components/app/logic/apps/formatValue";
import { displayLinkLabel, safeExternalUrl, safeMailtoUrl } from "@/components/app/logic/apps/safeUrl";
import type { AppFormattedValueProps } from "@/components/app/types/appsComponents.types";
import { Badge } from "@/components/ui/badge";

/** Renders a typed cell/field value with rich interactive affordances for link, email, badge, boolean, and code formats. */
export function AppFormattedValue({ value, format = "text", currency, fallback = "" }: AppFormattedValueProps) {
  const formatted = formatAppValue(value, format, currency);
  if (!formatted) return fallback ? <span className="text-muted-foreground">{fallback}</span> : null;

  if (format === "link") {
    const href = safeExternalUrl(formatted);
    if (!href) return <span>{formatted}</span>;
    return <button type="button" onClick={(event) => { event.stopPropagation(); void noraSystemClient.openExternalUrl(href); }} title={href}
      className="inline-flex max-w-full items-center gap-1 truncate text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <span className="truncate">{displayLinkLabel(href)}</span>
      <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
    </button>;
  }

  if (format === "email") {
    const href = safeMailtoUrl(formatted);
    if (!href) return <span>{formatted}</span>;
    return <button type="button" onClick={(event) => { event.stopPropagation(); void noraSystemClient.openExternalUrl(href); }} title={href}
      className="inline-flex max-w-full items-center gap-1 truncate text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <Mail className="size-3 shrink-0" aria-hidden="true" />
      <span className="truncate">{displayLinkLabel(href)}</span>
    </button>;
  }

  if (format === "badge") {
    return <Badge variant="secondary" className="w-fit text-[11px]">{formatted}</Badge>;
  }

  if (format === "boolean") {
    const truthy = formatted === "Yes";
    return <span className={truthy ? "inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400" : "inline-flex items-center gap-1 text-muted-foreground"}>
      {truthy ? <Check className="size-3.5" aria-hidden="true" /> : <Minus className="size-3.5" aria-hidden="true" />}
      {formatted}
    </span>;
  }

  if (format === "code") {
    return <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">{formatted}</code>;
  }

  return <>{formatted}</>;
}
