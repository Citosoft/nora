import { useState } from "react";
import type { ComponentFn } from "@json-render/react";
import { AlertCircle, AlertTriangle, Check, CheckCircle2, Copy, FolderOpen, Inbox, Info, Search } from "lucide-react";
import type { AppCatalog } from "@shared/apps/catalog";
import { appValueFormatSchema } from "@shared/apps/catalog";
import type { AppValueFormat } from "@shared/types/apps/apps.types";
import type { JsonValue } from "@main/jsonValue";
import { noraSystemClient } from "@/components/app/clients/noraSystemClient";
import { propChoice, propText } from "@/components/app/logic/apps/propText";
import { safeExternalUrl, safeImageUrl } from "@/components/app/logic/apps/safeUrl";
import { MarkdownRenderer } from "@/components/app/shared/MarkdownRenderer";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { AppFormattedValue } from "./AppFormattedValue";

const FORMATS = appValueFormatSchema.options;
const asFormat = (value: unknown): AppValueFormat | undefined => FORMATS.includes(value as AppValueFormat) ? value as AppValueFormat : undefined;

const CALLOUT_STYLES = {
  neutral: "border-border/80 bg-muted/40 text-foreground",
  info: "border-sky-500/30 bg-sky-500/10 text-foreground",
  success: "border-emerald-500/30 bg-emerald-500/10 text-foreground",
  warning: "border-amber-500/35 bg-amber-500/10 text-foreground",
  danger: "border-destructive/40 bg-destructive/10 text-foreground"
} as const;

const CALLOUT_ICONS = {
  neutral: Info,
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: AlertCircle
} as const;

const BADGE_TONES = { neutral: "secondary", info: "default", success: "success", warning: "warning", danger: "destructive" } as const;
const AVATAR_SIZES = { sm: "size-7 text-xs", md: "size-9 text-sm", lg: "size-12 text-base" } as const;
const EMPTY_ICONS = { inbox: Inbox, search: Search, folder: FolderOpen, alert: AlertCircle, check: CheckCircle2 } as const;

const openMarkdownLink = (href: string): void => {
  const safe = safeExternalUrl(href);
  if (safe) void noraSystemClient.openExternalUrl(safe);
};

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export const AppCallout: ComponentFn<AppCatalog, "Callout"> = ({ props }) => {
  const tone = propChoice(props.tone, ["neutral", "info", "success", "warning", "danger"] as const, "info");
  const Icon = CALLOUT_ICONS[tone];
  const title = propText(props.title);
  return <div role="note" className={cn("flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-sm", CALLOUT_STYLES[tone])}>
    <Icon className="mt-0.5 size-4 shrink-0 opacity-80" aria-hidden="true" />
    <div className="min-w-0 flex-1 space-y-1">
      {title && <p className="text-sm font-semibold leading-tight">{title}</p>}
      <MarkdownRenderer onLinkClick={openMarkdownLink} className="text-xs [&_p]:text-xs [&_p]:leading-5">{propText(props.markdown)}</MarkdownRenderer>
    </div>
  </div>;
};

export const AppCode: ComponentFn<AppCatalog, "Code"> = ({ props }) => {
  const code = propText(props.code);
  const title = propText(props.title);
  const language = propText(props.language);
  const copyable = props.copyable !== false;
  const [copied, setCopied] = useState(false);

  const copy = (): void => {
    void navigator.clipboard?.writeText(code).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    });
  };

  return <div className="overflow-hidden rounded-lg border border-border/70 bg-muted/40">
    {(title || language || copyable) && <div className="flex items-center justify-between gap-2 border-b border-border/50 px-3 py-1.5 text-[11px] text-muted-foreground">
      <span className="truncate font-medium">{title || language || "Code"}</span>
      {copyable && <button type="button" onClick={copy}
        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] transition hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {copied ? <Check className="size-3 text-emerald-500" aria-hidden="true" /> : <Copy className="size-3" aria-hidden="true" />}
        {copied ? "Copied" : "Copy"}
      </button>}
    </div>}
    <pre className="thin-scrollbar max-h-96 overflow-auto p-3 font-mono text-xs leading-relaxed text-foreground"><code>{code}</code></pre>
  </div>;
};

export const AppAvatar: ComponentFn<AppCatalog, "Avatar"> = ({ props }) => {
  const name = propText(props.name);
  const src = safeImageUrl(propText(props.src));
  const subtitle = propText(props.subtitle);
  const size = propChoice(props.size, ["sm", "md", "lg"] as const, "md");
  const [imgFailed, setImgFailed] = useState(false);
  return <div className="flex items-center gap-2.5">
    <div className={cn("relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted font-medium text-muted-foreground", AVATAR_SIZES[size])}>
      {src && !imgFailed
        ? <img src={src} alt={name} className="size-full object-cover" onError={() => setImgFailed(true)} />
        : <span aria-hidden="true">{initialsOf(name)}</span>}
    </div>
    <div className="min-w-0">
      <p className="truncate text-sm font-medium leading-tight">{name}</p>
      {subtitle && <p className="truncate text-xs text-muted-foreground">{subtitle}</p>}
    </div>
  </div>;
};

export const AppTagList: ComponentFn<AppCatalog, "TagList"> = ({ props }) => {
  const raw = props.tags;
  const tags = Array.isArray(raw)
    ? raw.map((entry) => propText(entry).trim()).filter(Boolean)
    : typeof raw === "string"
      ? raw.split(",").map((entry) => entry.trim()).filter(Boolean)
      : [];
  const variant = BADGE_TONES[propChoice(props.tone, ["neutral", "info", "success", "warning", "danger"] as const, "neutral")];
  if (!tags.length) return null;
  return <div className="flex flex-wrap gap-1.5">
    {tags.map((tag, index) => <Badge key={`${tag}-${index}`} variant={variant} className="w-fit text-[11px]">{tag}</Badge>)}
  </div>;
};

export const AppKeyValue: ComponentFn<AppCatalog, "KeyValue"> = ({ props }) => {
  const layout = propChoice(props.layout, ["grid", "row"] as const, "grid");
  const items = Array.isArray(props.items)
    ? props.items.flatMap((entry) => entry && typeof entry === "object"
      ? [{ label: propText(entry.label), value: entry.value as JsonValue | undefined, format: asFormat(entry.format), currency: typeof entry.currency === "string" ? entry.currency : undefined }]
      : [])
    : [];
  if (!items.length) return null;
  if (layout === "row") {
    return <div className="flex flex-wrap gap-x-6 gap-y-2">
      {items.map((item, index) => <div key={index} className="flex flex-col gap-0.5">
        <span className="text-[11px] text-muted-foreground">{item.label}</span>
        <span className="text-sm font-medium"><AppFormattedValue value={item.value} format={item.format} currency={item.currency} fallback="—" /></span>
      </div>)}
    </div>;
  }
  return <dl className="grid grid-cols-[minmax(6rem,auto)_1fr] gap-x-4 gap-y-2 text-sm">
    {items.map((item, index) => <div key={index} className="contents">
      <dt className="text-xs font-medium text-muted-foreground">{item.label}</dt>
      <dd className="min-w-0 break-words"><AppFormattedValue value={item.value} format={item.format} currency={item.currency} fallback="—" /></dd>
    </div>)}
  </dl>;
};

export const AppEmptyState: ComponentFn<AppCatalog, "EmptyState"> = ({ props, children }) => {
  const Icon = EMPTY_ICONS[propChoice(props.icon, ["inbox", "search", "folder", "alert", "check"] as const, "inbox")];
  const title = propText(props.title);
  const description = propText(props.description);
  return <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border/70 px-6 py-8 text-center">
    <div className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
      <Icon className="size-5" aria-hidden="true" />
    </div>
    <p className="text-sm font-medium">{title}</p>
    {description && <p className="max-w-sm text-xs text-muted-foreground">{description}</p>}
    {children && <div className="mt-2 flex flex-wrap justify-center gap-2">{children}</div>}
  </div>;
};
