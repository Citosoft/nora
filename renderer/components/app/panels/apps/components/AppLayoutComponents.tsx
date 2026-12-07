import { Children, useState } from "react";
import type { ComponentFn } from "@json-render/react";
import { useStateStore } from "@json-render/react";
import type { AppCatalog } from "@shared/apps/catalog";
import { noraSystemClient } from "@/components/app/clients/noraSystemClient";
import { safeExternalUrl } from "@/components/app/logic/apps/safeUrl";
import { MarkdownRenderer } from "@/components/app/shared/MarkdownRenderer";
import { propChoice, propNumber, propText } from "@/components/app/logic/apps/propText";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const GAPS = { sm: "gap-2", md: "gap-4", lg: "gap-6" } as const;
const ALIGN = { start: "items-start", center: "items-center", end: "items-end", stretch: "items-stretch" } as const;
const JUSTIFY = { start: "justify-start", center: "justify-center", end: "justify-end", between: "justify-between" } as const;
const TEXT_ALIGN = { left: "text-left", center: "text-center", right: "text-right" } as const;
const TEXT_SIZE = { xs: "text-xs", sm: "text-sm", base: "text-base" } as const;
const TONES = { neutral: "secondary", info: "default", success: "success", warning: "warning", danger: "destructive" } as const;

const openMarkdownLink = (href: string): void => {
  const safe = safeExternalUrl(href);
  if (safe) void noraSystemClient.openExternalUrl(safe);
};

/** Columns collapse with the canvas width (see `.app-grid` in styles.css), so the same app reads well beside its builder thread. */
export const AppGrid: ComponentFn<AppCatalog, "Grid"> = ({ props, children }) =>
  <div className="app-grid" data-columns={propNumber(props.columns, 2)}>{children}</div>;

export const AppStack: ComponentFn<AppCatalog, "Stack"> = ({ props, children }) => {
  const direction = propChoice(props.direction, ["column", "row"], "column");
  const align = propChoice(props.align, ["start", "center", "end", "stretch"], direction === "row" ? "start" : "stretch");
  const justify = propChoice(props.justify, ["start", "center", "end", "between"], "start");
  return <div className={cn("flex", direction === "row" ? "flex-row flex-wrap" : "flex-col", ALIGN[align], JUSTIFY[justify], GAPS[propChoice(props.gap, ["sm", "md", "lg"], "md")])}>{children}</div>;
};

export const AppHeading: ComponentFn<AppCatalog, "Heading"> = ({ props }) => {
  const level = propNumber(props.level, 2);
  const text = propText(props.text);
  const subtitle = propText(props.subtitle);
  const align = TEXT_ALIGN[propChoice(props.align, ["left", "center", "right"], "left")];
  const heading = level === 1
    ? <h1 className={cn("text-2xl font-semibold tracking-tight", align)}>{text}</h1>
    : level === 3
      ? <h3 className={cn("text-sm font-semibold", align)}>{text}</h3>
      : <h2 className={cn("text-lg font-semibold tracking-tight", align)}>{text}</h2>;
  if (!subtitle) return heading;
  return <div className={cn("flex flex-col gap-0.5", align)}>{heading}<p className="text-xs text-muted-foreground">{subtitle}</p></div>;
};

export const AppText: ComponentFn<AppCatalog, "Text"> = ({ props }) => {
  const size = TEXT_SIZE[propChoice(props.size, ["xs", "sm", "base"], "sm")];
  const align = TEXT_ALIGN[propChoice(props.align, ["left", "center", "right"], "left")];
  return <MarkdownRenderer onLinkClick={openMarkdownLink} className={cn(size, align, props.muted === true && "text-muted-foreground [&_p]:text-muted-foreground")}>{propText(props.markdown)}</MarkdownRenderer>;
};

export const AppBadge: ComponentFn<AppCatalog, "Badge"> = ({ props }) =>
  <Badge variant={TONES[propChoice(props.tone, ["neutral", "info", "success", "warning", "danger"], "neutral")]} className="w-fit">{propText(props.text)}</Badge>;

/** The nth child is the nth tab's content; only the chosen one renders, and the choice is written to `selectPath` when given. */
export const AppTabs: ComponentFn<AppCatalog, "Tabs"> = ({ props, children }) => {
  const tabs = Array.isArray(props.tabs) ? props.tabs.flatMap((entry) => entry && typeof entry === "object" && typeof entry.id === "string" ? [{ id: entry.id, label: propText(entry.label) || entry.id }] : []) : [];
  const path = propText(props.selectPath);
  const { get, set } = useStateStore();
  const [local, setLocal] = useState(tabs[0]?.id ?? "");
  const stored = path ? get(path) : undefined;
  const chosen = typeof stored === "string" && tabs.some((tab) => tab.id === stored) ? stored : tabs.some((tab) => tab.id === local) ? local : tabs[0]?.id ?? "";
  const choose = (id: string): void => { setLocal(id); if (path) set(path, id); };
  const panels = Children.toArray(children);
  const index = tabs.findIndex((tab) => tab.id === chosen);
  return <div className="flex min-w-0 flex-col gap-4">
    <div role="tablist" className="flex flex-wrap gap-1 border-b border-border/60">
      {tabs.map((tab) => <button key={tab.id} type="button" role="tab" aria-selected={tab.id === chosen} onClick={() => choose(tab.id)}
        className={cn("-mb-px border-b-2 px-3 py-2 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          tab.id === chosen ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>{tab.label}</button>)}
    </div>
    <div role="tabpanel" className="flex min-w-0 flex-col gap-4">{index >= 0 ? panels[index] ?? null : null}</div>
  </div>;
};
