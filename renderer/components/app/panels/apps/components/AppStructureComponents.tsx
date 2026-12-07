import { Children, useState } from "react";
import type { ComponentFn } from "@json-render/react";
import { useStateStore } from "@json-render/react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { AppCatalog } from "@shared/apps/catalog";
import { propChoice, propText } from "@/components/app/logic/apps/propText";
import { Dialog, DialogBody, DialogContent } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const DIALOG_SIZES = { sm: "w-[min(440px,calc(100vw-2rem))]", md: "w-[min(640px,calc(100vw-2rem))]", lg: "w-[min(860px,calc(100vw-2rem))]" } as const;

export const AppDivider: ComponentFn<AppCatalog, "Divider"> = ({ props }) => {
  const label = propText(props.label);
  if (!label) return <hr className="my-1 border-border/60" />;
  return <div className="my-1 flex items-center gap-3" role="separator" aria-label={label}>
    <div className="h-px flex-1 bg-border/60" />
    <span className="text-xs font-medium text-muted-foreground">{label}</span>
    <div className="h-px flex-1 bg-border/60" />
  </div>;
};

/** Two-pane layout that collapses vertically on narrow canvases (see `.app-split` in styles.css). */
export const AppSplit: ComponentFn<AppCatalog, "Split"> = ({ props, children }) =>
  <div className="app-split" data-ratio={propChoice(props.ratio, ["1:1", "1:2", "2:1", "1:3", "3:1"] as const, "1:2")}>{children}</div>;

/** Collapsible sections; the nth child is the nth item's body. */
export const AppAccordion: ComponentFn<AppCatalog, "Accordion"> = ({ props, children }) => {
  const items = Array.isArray(props.items)
    ? props.items.flatMap((entry) => entry && typeof entry === "object" && typeof entry.id === "string"
      ? [{ id: entry.id, title: propText(entry.title) || entry.id, subtitle: propText(entry.subtitle) }] : [])
    : [];
  const multiple = props.multiple === true;
  const initial = Array.isArray(props.defaultOpen)
    ? props.defaultOpen.filter((entry): entry is string => typeof entry === "string")
    : [];
  const [openIds, setOpenIds] = useState<string[]>(multiple ? initial : initial.slice(0, 1));
  const panels = Children.toArray(children);

  const toggle = (id: string): void => {
    setOpenIds((current) => {
      const isOpen = current.includes(id);
      if (isOpen) return current.filter((entry) => entry !== id);
      return multiple ? [...current, id] : [id];
    });
  };

  return <div className="divide-y divide-border/60 rounded-lg border border-border/70 bg-card">
    {items.map((item, index) => {
      const isOpen = openIds.includes(item.id);
      return <div key={item.id}>
        <button type="button" aria-expanded={isOpen} onClick={() => toggle(item.id)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{item.title}</span>
            {item.subtitle && <span className="block truncate text-xs text-muted-foreground">{item.subtitle}</span>}
          </span>
          {isOpen ? <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            : <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
        </button>
        {isOpen && <div className="flex flex-col gap-3 border-t border-border/40 px-4 py-3">{panels[index] ?? null}</div>}
      </div>;
    })}
  </div>;
};

/** Single expandable disclosure panel. */
export const AppCollapsible: ComponentFn<AppCatalog, "Collapsible"> = ({ props, children }) => {
  const [open, setOpen] = useState(props.defaultOpen === true);
  return <div className="rounded-lg border border-border/70 bg-card">
    <button type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)}
      className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-sm font-medium transition hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <span className="truncate">{propText(props.title)}</span>
      {open ? <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        : <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
    </button>
    {open && <div className="flex flex-col gap-3 border-t border-border/40 px-3.5 py-3">{children}</div>}
  </div>;
};

/** Modal dialog controlled by a state path; truthy opens it, closing writes false. */
export const AppDialog: ComponentFn<AppCatalog, "Dialog"> = ({ props, children }) => {
  const path = propText(props.openPath);
  const { get, set } = useStateStore();
  const open = path ? Boolean(get(path)) : false;
  const close = (): void => { if (path) set(path, false); };
  const title = propText(props.title);
  const description = propText(props.description);
  const size = propChoice(props.size, ["sm", "md", "lg"] as const, "md");

  return <Dialog open={open} onOpenChange={(next) => { if (!next) close(); }}>
    <DialogContent headerTitle={title} onClose={close} className={cn(DIALOG_SIZES[size])}>
      <DialogBody className="flex flex-col gap-4">
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
        {children}
      </DialogBody>
    </DialogContent>
  </Dialog>;
};
