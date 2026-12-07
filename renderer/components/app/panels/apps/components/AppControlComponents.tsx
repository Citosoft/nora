import { useId, useState } from "react";
import type { ComponentFn } from "@json-render/react";
import { useBoundProp, useStateStore } from "@json-render/react";
import { Check, ChevronDown, Copy, Search, X } from "lucide-react";
import type { AppCatalog } from "@shared/apps/catalog";
import type { JsonValue } from "@main/jsonValue";
import { useAppRuntimeContext } from "@/components/app/context/appRuntimeContext";
import { propChoice, propJson, propNumber, propText } from "@/components/app/logic/apps/propText";
import type { AppOptionItem } from "@/components/app/types/appsComponents.types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PopoverMenu, PopoverMenuItem } from "@/components/ui/popover-menu";
import { cn } from "@/lib/utils";

const BUTTON_VARIANTS = { primary: "default", secondary: "secondary", outline: "outline", ghost: "ghost", destructive: "outline" } as const;
const LABEL_CLASS = "text-xs font-medium text-muted-foreground";

const optionsOf = (value: unknown): AppOptionItem[] => Array.isArray(value)
  ? value.flatMap((entry) => entry && typeof entry === "object" && typeof entry.value === "string"
    ? [{ value: entry.value, label: typeof entry.label === "string" ? entry.label : entry.value, ...(typeof entry.description === "string" ? { description: entry.description } : {}) }]
    : [])
  : [];

export const AppSwitch: ComponentFn<AppCatalog, "Switch"> = ({ props, bindings }) => {
  const id = useId();
  const [checked, setChecked] = useBoundProp<boolean>(typeof props.checked === "boolean" ? props.checked : undefined, bindings?.checked);
  const isOn = Boolean(checked);
  const label = propText(props.label);
  const description = propText(props.description);
  return <div className="flex items-center justify-between gap-3">
    <label htmlFor={id} className="min-w-0 cursor-pointer">
      <span className="block text-sm font-medium leading-tight">{label}</span>
      {description && <span className="block text-xs text-muted-foreground">{description}</span>}
    </label>
    <button id={id} type="button" role="switch" aria-checked={isOn} onClick={() => setChecked(!isOn)}
      className={cn("relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        isOn ? "bg-primary" : "bg-muted-foreground/30")}>
      <span className={cn("pointer-events-none block size-4 rounded-full bg-background shadow-sm transition-transform", isOn ? "translate-x-4" : "translate-x-0")} />
    </button>
  </div>;
};

export const AppRadioGroup: ComponentFn<AppCatalog, "RadioGroup"> = ({ props, bindings }) => {
  const groupId = useId();
  const [value, setValue] = useBoundProp<string>(typeof props.value === "string" ? props.value : undefined, bindings?.value);
  const options = optionsOf(props.options);
  const direction = propChoice(props.direction, ["column", "row"] as const, "column");
  return <fieldset className="flex flex-col gap-1.5">
    <legend className={LABEL_CLASS}>{propText(props.label)}</legend>
    <div className={cn("flex gap-2.5", direction === "row" ? "flex-row flex-wrap" : "flex-col")}>
      {options.map((option) => (
        <label key={option.value} className="flex cursor-pointer items-start gap-2 text-sm">
          <input type="radio" name={groupId} value={option.value} checked={value === option.value} onChange={() => setValue(option.value)}
            className="mt-0.5 size-4 accent-primary" />
          <span className="min-w-0">
            <span className="block leading-tight">{option.label}</span>
            {option.description && <span className="block text-xs text-muted-foreground">{option.description}</span>}
          </span>
        </label>
      ))}
    </div>
  </fieldset>;
};

export const AppSegmentedControl: ComponentFn<AppCatalog, "SegmentedControl"> = ({ props, bindings }) => {
  const [value, setValue] = useBoundProp<string>(typeof props.value === "string" ? props.value : undefined, bindings?.value);
  const options = optionsOf(props.options);
  const label = propText(props.label);
  const current = value ?? options[0]?.value ?? "";
  return <div className="flex flex-col gap-1">
    {label && <span className={LABEL_CLASS}>{label}</span>}
    <div role="radiogroup" aria-label={label || "Options"} className="inline-flex w-fit flex-wrap rounded-md border border-border/70 bg-muted/40 p-0.5">
      {options.map((option) => {
        const active = option.value === current;
        return <button key={option.value} type="button" role="radio" aria-checked={active} onClick={() => setValue(option.value)}
          className={cn("rounded px-2.5 py-1 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            active ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
          {option.label}
        </button>;
      })}
    </div>
  </div>;
};

export const AppMultiSelect: ComponentFn<AppCatalog, "MultiSelect"> = ({ props, bindings }) => {
  const [values, setValues] = useBoundProp<string[]>(Array.isArray(props.values) ? props.values.filter((entry): entry is string => typeof entry === "string") : undefined, bindings?.values);
  const selected = Array.isArray(values) ? values : [];
  const options = optionsOf(props.options);

  const toggle = (optionValue: string): void => {
    setValues(selected.includes(optionValue) ? selected.filter((entry) => entry !== optionValue) : [...selected, optionValue]);
  };

  return <div className="flex flex-col gap-1.5">
    <span className={LABEL_CLASS}>{propText(props.label)}</span>
    <div className="flex flex-wrap gap-1.5">
      {options.map((option) => {
        const active = selected.includes(option.value);
        return <button key={option.value} type="button" aria-pressed={active} onClick={() => toggle(option.value)}
          className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            active ? "border-primary bg-primary/15 text-primary" : "border-border/70 bg-background text-muted-foreground hover:border-border hover:text-foreground")}>
          {active && <Check className="size-3" aria-hidden="true" />}
          {option.label}
        </button>;
      })}
    </div>
  </div>;
};

export const AppSlider: ComponentFn<AppCatalog, "Slider"> = ({ props, bindings }) => {
  const id = useId();
  const min = propNumber(props.min, 0);
  const max = propNumber(props.max, 100);
  const step = propNumber(props.step, 1);
  const unit = propText(props.unit);
  const [value, setValue] = useBoundProp<number>(typeof props.value === "number" ? props.value : undefined, bindings?.value);
  const current = typeof value === "number" && Number.isFinite(value) ? value : min;
  return <div className="flex flex-col gap-1.5">
    <div className="flex items-center justify-between gap-2">
      <label htmlFor={id} className={LABEL_CLASS}>{propText(props.label)}</label>
      <span className="text-xs font-medium tabular-nums text-foreground">{current}{unit}</span>
    </div>
    <input id={id} type="range" min={min} max={max} step={step} value={current}
      onChange={(event) => setValue(Number(event.target.value))}
      className="h-2 w-full cursor-pointer accent-primary" />
  </div>;
};

export const AppSearchInput: ComponentFn<AppCatalog, "SearchInput"> = ({ props, bindings }) => {
  const id = useId();
  const [value, setValue] = useBoundProp<string>(typeof props.value === "string" ? props.value : undefined, bindings?.value);
  const label = propText(props.label);
  const current = value ?? "";
  return <div className="flex flex-col gap-1">
    {label && <label htmlFor={id} className={LABEL_CLASS}>{label}</label>}
    <div className="relative">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input id={id} type="search" aria-label={label || propText(props.placeholder) || "Search"} placeholder={propText(props.placeholder) || "Search..."}
        value={current} onChange={(event) => setValue(event.target.value)} className="h-9 pl-8 pr-8 text-sm" />
      {current && <button type="button" aria-label="Clear search" onClick={() => setValue("")}
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <X className="size-3.5" aria-hidden="true" />
      </button>}
    </div>
  </div>;
};

export const AppCopyButton: ComponentFn<AppCatalog, "CopyButton"> = ({ props }) => {
  const value = propText(props.value);
  const label = propText(props.label) || "Copy";
  const variant = propChoice(props.variant, ["primary", "secondary", "outline", "ghost", "destructive"] as const, "outline");
  const [copied, setCopied] = useState(false);

  const copy = (): void => {
    void navigator.clipboard?.writeText(value).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    });
  };

  return <Button type="button" size="sm" variant={BUTTON_VARIANTS[variant]} className={cn("w-fit gap-1.5", variant === "destructive" && "text-destructive")} onClick={copy}>
    {copied ? <Check className="size-3.5 text-emerald-500" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
    {copied ? "Copied" : label}
  </Button>;
};

/** Dropdown menu of connector actions built on PopoverMenu so it remains interactive inside modal Dialogs. */
export const AppActionMenu: ComponentFn<AppCatalog, "ActionMenu"> = ({ props }) => {
  const runtime = useAppRuntimeContext();
  const { get } = useStateStore();
  const label = propText(props.label) || "Actions";
  const variant = propChoice(props.variant, ["primary", "secondary", "outline", "ghost", "destructive"] as const, "outline");
  const items = Array.isArray(props.items)
    ? props.items.flatMap((entry) => entry && typeof entry === "object" && typeof entry.actionId === "string"
      ? [{ label: propText(entry.label) || entry.actionId, actionId: entry.actionId, item: entry.item, destructive: entry.destructive === true }]
      : [])
    : [];

  if (!items.length) return null;
  return <PopoverMenu label={label} align="start" trigger={
    <Button type="button" size="sm" variant={BUTTON_VARIANTS[variant]} className={cn("w-fit gap-1", variant === "destructive" && "text-destructive")}>
      {label}<ChevronDown className="size-3.5" aria-hidden="true" />
    </Button>
  }>
    {items.map((entry, index) => (
      <PopoverMenuItem key={`${entry.actionId}-${index}`} destructive={entry.destructive} onSelect={() => {
        const resolved = typeof entry.item === "string" && entry.item.startsWith("/") ? get(entry.item) : entry.item;
        runtime.runAction(entry.actionId, propJson(resolved) as JsonValue | undefined);
      }}>
        {entry.label}
      </PopoverMenuItem>
    ))}
  </PopoverMenu>;
};
