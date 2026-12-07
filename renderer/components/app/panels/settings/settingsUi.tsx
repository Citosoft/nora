import { settingAnchorAttributes } from "@/components/app/logic/settingsSearch";
import { getTerminalFontFamily, getTerminalPreviewPalette } from "@/components/app/logic/terminalPresentation";
import type { ResolvedTheme, TerminalFontId, TerminalThemeId } from "@/components/app/types";
import { ForgeProviderIcon } from "@/components/app/views/ForgeProviderIcon";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function TerminalThemePreview({
  terminalThemeId,
  terminalFontId,
  resolvedTheme
}: {
  terminalThemeId: TerminalThemeId;
  terminalFontId: TerminalFontId;
  resolvedTheme: ResolvedTheme;
}) {
  const palette = getTerminalPreviewPalette(terminalThemeId, resolvedTheme);
  const fontFamily = getTerminalFontFamily(terminalFontId);

  return (
    <div
      className="overflow-hidden rounded-lg border border-border/70 shadow-sm"
      style={{ backgroundColor: palette.background, color: palette.foreground }}
    >
      <div
        className="flex items-center justify-between border-b px-3 py-2 text-[10px]"
        style={{ borderColor: "rgba(255,255,255,0.08)" }}
      >
        <div className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-red-400" />
          <span className="size-2 rounded-full bg-yellow-400" />
          <span className="size-2 rounded-full bg-green-400" />
        </div>
        <span className="font-medium opacity-80">terminal-preview</span>
      </div>
      <div className="space-y-2 px-3 py-3 text-[10px] leading-5" style={{ fontFamily }}>
        <div>
          <span style={{ color: palette.green }}>you@nora</span>
          <span style={{ color: palette.foreground }}>:~$ </span>
          <span style={{ color: palette.blue }}>npm run dev</span>
        </div>
        <div>
          <span style={{ color: palette.cyan }}>ready</span>
          <span style={{ color: palette.foreground }}> on </span>
          <span style={{ color: palette.magenta }}>http://localhost:3000</span>
        </div>
        <div className="flex items-center gap-2">
          <span style={{ color: palette.red }}>ERR</span>
          <span style={{ color: palette.yellow }}>WARN</span>
          <span style={{ color: palette.green }}>OK</span>
          <span style={{ color: palette.white }}>TEXT</span>
          <span style={{ color: palette.black, opacity: 0.8 }}>DIM</span>
        </div>
      </div>
    </div>
  );
}

/** Applied to setting containers that search can reveal (see `useSettingRowReveal`). */
export const settingRevealHighlightClassName = "transition-colors duration-500 data-[search-revealed=true]:bg-accent/50";

export function SettingRow({
  title,
  searchTitle,
  description,
  control
}: {
  title: ReactNode;
  /** Search index title; defaults to `title` when it is a string. */
  searchTitle?: string;
  description: string;
  control: ReactNode;
}) {
  return (
    <div
      {...settingAnchorAttributes(searchTitle ?? (typeof title === "string" ? title : undefined))}
      className={`grid gap-4 rounded-lg border-b border-border/60 py-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start ${settingRevealHighlightClassName}`}
    >
      <div className="min-w-0">
        <div className="text-sm font-medium text-foreground">{title}</div>
        <div className="mt-1 text-sm leading-6 text-muted-foreground">{description}</div>
      </div>
      <div className="min-w-0">{control}</div>
    </div>
  );
}

export function IntegrationTitle({
  provider,
  label
}: {
  provider: "github" | "gitlab" | "vercel";
  label: string;
}) {
  return (
    <div className="flex items-center gap-2">
      {provider === "vercel" ? (
        <svg viewBox="0 0 24 24" className="size-4 shrink-0 fill-current" aria-hidden="true">
          <path d="M12 4 20 18H4L12 4Z" />
        </svg>
      ) : (
        <ForgeProviderIcon provider={provider} className="size-4 shrink-0" />
      )}
      <span>{label}</span>
    </div>
  );
}

export function ToggleButton({
  checked,
  onChange,
  label,
  accessibleName,
  disabled = false
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  /** Names what the switch controls when several identical switches share a page. */
  accessibleName?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      role="switch"
      aria-checked={checked}
      aria-label={accessibleName}
      onClick={() => onChange(!checked)}
      className={[
        "flex w-full items-center justify-between rounded-md border px-3 py-2 text-left transition disabled:opacity-50 disabled:cursor-not-allowed",
        checked
          ? "border-primary/40 bg-primary/10 text-foreground"
          : "border-border/70 bg-background text-muted-foreground hover:border-primary/25 hover:text-foreground"
      ].join(" ")}
    >
      <span className="text-sm">{label}</span>
      <SwitchTrack checked={checked} />
    </button>
  );
}

function SwitchTrack({ checked }: { checked: boolean }) {
  return (
    <span className={["relative inline-flex h-5 w-9 shrink-0 rounded-full transition", checked ? "bg-primary" : "bg-muted"].join(" ")}>
      <span className={["absolute top-0.5 size-4 rounded-full bg-white transition", checked ? "left-[18px]" : "left-0.5"].join(" ")} />
    </span>
  );
}

/** A bare switch for card rows, where the row title already says what it controls. */
export function SettingsSwitch({
  checked,
  onChange,
  accessibleName,
  disabled = false
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  accessibleName: string;
  disabled?: boolean;
}) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={accessibleName} disabled={disabled}
      onClick={() => onChange(!checked)}
      className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50">
      <SwitchTrack checked={checked} />
    </button>
  );
}

/** A bordered group of `SettingsCardRow`s separated by hairlines. */
export function SettingsCard({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <section aria-label={label} className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/70 bg-card">
      {children}
    </section>
  );
}

export function SettingsCardRow({
  title,
  searchTitle,
  description,
  control
}: {
  title: ReactNode;
  /** Search index title; defaults to `title` when it is a string. */
  searchTitle?: string;
  description?: ReactNode;
  control?: ReactNode;
}) {
  return (
    <div
      {...settingAnchorAttributes(searchTitle ?? (typeof title === "string" ? title : undefined))}
      className={`flex items-center justify-between gap-4 px-5 py-4 ${settingRevealHighlightClassName}`}
    >
      <div className="min-w-0">
        <div className="text-sm font-medium text-foreground">{title}</div>
        {description ? <div className="mt-0.5 text-sm text-muted-foreground">{description}</div> : null}
      </div>
      {control ? <div className="flex shrink-0 items-center gap-2">{control}</div> : null}
    </div>
  );
}

export function SettingsSectionHeader({
  title,
  description,
  icon: Icon
}: {
  title: string;
  description: string;
  icon: LucideIcon;
}) {
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-2 text-foreground">
        <Icon className="size-5" aria-hidden="true" />
        <div className="text-xl font-semibold">{title}</div>
      </div>
      <div className="mt-1 text-sm text-muted-foreground">{description}</div>
    </div>
  );
}
