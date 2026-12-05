import { useEffect, useState } from "react";
import { BookOpen, CalendarDays, FileText, FolderOpen, Globe, Sparkles, Trash2 } from "lucide-react";
import { BOT_HOME_FILE_MAX_CHARS, BOT_HOME_FILE_META, BOT_HOME_FILES } from "@shared/bots/home";
import type { BotHomeEditableTarget } from "@shared/types/bots/home.types";
import { useBotHome } from "@/components/app/hooks/useBotHome";
import type { BotHomeFilesSectionProps } from "@/components/app/types/botHome.types";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { BotKnowledgeSection } from "./BotKnowledgeSection";

type SelectedTab = BotHomeEditableTarget | "daily-logs" | "knowledge";

function isHomeFileTab(tab: SelectedTab): tab is BotHomeEditableTarget {
  return tab !== "daily-logs" && tab !== "knowledge";
}

export function BotHomeFilesSection({ botId, workspaceId, disabled = false, compact = false, layout = "stacked", onSoulSaved }: BotHomeFilesSectionProps) {
  const home = useBotHome(botId, workspaceId);
  const [selected, setSelected] = useState<SelectedTab>("SOUL.md");
  const [draft, setDraft] = useState("");
  const [dirty, setDirty] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [dailyContent, setDailyContent] = useState<string>("");

  const activeFile = isHomeFileTab(selected) && selected !== "global-user"
    ? home.snapshot?.files.find((entry) => entry.name === selected) ?? null
    : null;

  useEffect(() => {
    if (!home.snapshot || dirty) return;
    if (selected === "global-user") {
      setDraft(home.snapshot.globalUserContent);
    } else if (isHomeFileTab(selected)) {
      const found = home.snapshot.files.find((entry) => entry.name === selected);
      setDraft(found?.content ?? "");
    }
  }, [home.snapshot, selected, dirty]);

  useEffect(() => {
    if (selected !== "daily-logs" || !home.snapshot) return;
    const targetDate = selectedDate ?? home.snapshot.dailyLogs[0]?.date ?? null;
    if (!targetDate) {
      setDailyContent("");
      return;
    }
    if (targetDate !== selectedDate) setSelectedDate(targetDate);
    void home.readDailyLog(targetDate).then((content) => {
      if (content !== null) setDailyContent(content);
    });
  }, [selected, selectedDate, home.snapshot?.dailyLogs.length]);

  const switchTab = (tab: SelectedTab): void => {
    setSelected(tab);
    setDirty(false);
    if (!home.snapshot) return;
    if (tab === "global-user") {
      setDraft(home.snapshot.globalUserContent);
    } else if (isHomeFileTab(tab)) {
      setDraft(home.snapshot.files.find((entry) => entry.name === tab)?.content ?? "");
    }
  };

  const save = async (): Promise<void> => {
    if (!isHomeFileTab(selected)) return;
    const ok = await home.writeFile(selected, draft);
    if (ok) {
      setDirty(false);
      if (selected === "SOUL.md") onSoulSaved?.(draft.trim());
    }
  };

  const remove = async (): Promise<void> => {
    if (!isHomeFileTab(selected) || selected === "global-user") return;
    const ok = await home.deleteFile(selected);
    if (ok) {
      setDraft("");
      setDirty(false);
    }
  };

  const applyStarter = (): void => {
    if (!isHomeFileTab(selected)) return;
    const text = selected === "global-user"
      ? "# About Me\n\n- Role & focus:\n- Communication preferences:\n- Tools & conventions:\n"
      : BOT_HOME_FILE_META[selected].starter;
    setDraft(text);
    setDirty(true);
  };

  const meta = isHomeFileTab(selected) && selected !== "global-user" ? BOT_HOME_FILE_META[selected] : null;
  const locked = disabled || home.busy;
  const isSplit = layout === "split";

  const editorPane = home.loading && !home.snapshot ? (
    <p className="py-6 text-xs text-muted-foreground">Loading bot files…</p>
  ) : selected === "knowledge" ? (
    <BotKnowledgeSection home={home} disabled={locked} compact={compact} />
  ) : selected === "daily-logs" ? (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">Episodic daily journals under <code>memory/YYYY-MM-DD.md</code> shared across this bot’s direct chat, routines, and group threads.</p>
      {home.snapshot?.dailyLogs.length ? (
        <div className="space-y-2.5">
          <div className="flex flex-wrap gap-1.5">
            {home.snapshot.dailyLogs.slice(0, 14).map((log) => (
              <button key={log.date} type="button" onClick={() => setSelectedDate(log.date)}
                className={cn("rounded-md border px-2 py-1 text-xs transition-colors",
                  selectedDate === log.date ? "border-primary bg-primary/10 font-medium text-foreground" : "border-border text-muted-foreground hover:text-foreground")}>
                {log.date}
              </button>
            ))}
          </div>
          <pre className={cn("overflow-auto whitespace-pre-wrap rounded-md border bg-muted/35 p-3 font-mono text-xs leading-relaxed", isSplit ? "max-h-[340px]" : "max-h-56")}>
            {dailyContent || "Empty log."}
          </pre>
        </div>
      ) : (
        <div className="rounded-md border border-dashed p-4 text-xs text-muted-foreground">
          No daily logs yet. The bot writes entries via <code>append_daily_log</code> and background memory reviews.
        </div>
      )}
    </div>
  ) : (
    <div className="space-y-2.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">{selected === "global-user" ? "Global USER.md" : selected}</span>
            {activeFile?.location === "shared" && <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">Shared in repo</span>}
            {dirty && <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[11px] text-amber-600 dark:text-amber-400">Unsaved</span>}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {selected === "global-user"
              ? "Shared across all bots (~/.nora/USER.md). Layered underneath each bot's own USER.md."
              : meta?.description}
          </p>
        </div>
      </div>

      <Textarea
        value={draft}
        maxLength={BOT_HOME_FILE_MAX_CHARS}
        disabled={locked}
        rows={isSplit ? 14 : compact ? 7 : 9}
        className={cn("resize-y font-mono text-xs leading-relaxed", isSplit ? "min-h-[280px]" : "min-h-[150px]")}
        placeholder={selected === "global-user" ? "# About Me\n\nPreferences, role, and recurring context shared with every bot." : meta?.placeholder}
        onChange={(event) => { setDraft(event.target.value); setDirty(true); }}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <span className="text-[11px] text-muted-foreground">{draft.length.toLocaleString()} / {BOT_HOME_FILE_MAX_CHARS.toLocaleString()}</span>
        <div className="flex items-center gap-1.5">
          {!draft.trim() && <Button type="button" variant="ghost" size="sm" className="h-7 gap-1 px-2 text-xs" disabled={locked} onClick={applyStarter}>
            <Sparkles className="size-3" aria-hidden="true" />Use starter
          </Button>}
          {selected !== "global-user" && selected !== "SOUL.md" && activeFile?.exists && (
            <Button type="button" variant="ghost" size="sm" className="h-7 gap-1 px-2 text-xs text-destructive hover:text-destructive" disabled={locked}
              onClick={() => void remove()}>
              <Trash2 className="size-3" aria-hidden="true" />Remove
            </Button>
          )}
          <Button type="button" size="sm" className="h-7 px-3 text-xs" disabled={locked || !dirty} onClick={() => void save()}>
            {home.busy ? "Saving…" : `Save ${selected === "global-user" ? "USER.md" : selected}`}
          </Button>
        </div>
      </div>
    </div>
  );

  return <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="min-w-0">
        <h4 className="text-sm font-medium">Bot home files</h4>
        <p className="text-xs text-muted-foreground">Standard Markdown files loaded live into this bot’s context.</p>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <Button type="button" variant="outline" size="sm" className="h-7 gap-1.5 px-2.5 text-xs" disabled={locked}
          onClick={() => void home.openFolder("local")}>
          <FolderOpen className="size-3.5" aria-hidden="true" />Open folder
        </Button>
        {home.snapshot?.sharedPath && <Button type="button" variant="ghost" size="sm" className="h-7 gap-1.5 px-2 text-xs" disabled={locked}
          onClick={() => void home.openFolder("shared")}>
          Shared folder
        </Button>}
      </div>
    </div>

    {isSplit ? (
      <div className="grid gap-5 md:grid-cols-[200px_minmax(0,1fr)]">
        <div className="space-y-1" role="tablist" aria-label="Bot home files" aria-orientation="vertical">
          {BOT_HOME_FILES.map((name) => {
            const state = home.snapshot?.files.find((entry) => entry.name === name);
            return <button key={name} type="button" role="tab" aria-selected={selected === name}
              onClick={() => switchTab(name)}
              className={cn(
                "flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs transition-colors",
                selected === name ? "bg-primary/10 font-medium text-foreground ring-1 ring-inset ring-primary/40" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
              )}>
              <span className="flex min-w-0 items-center gap-2">
                <FileText className="size-3.5 shrink-0 opacity-70" aria-hidden="true" />
                <span className="truncate">{name}</span>
              </span>
              {state?.exists && <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />}
            </button>;
          })}
          <div className="my-2 border-t" />
          <button type="button" role="tab" aria-selected={selected === "global-user"} onClick={() => switchTab("global-user")}
            className={cn(
              "flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs transition-colors",
              selected === "global-user" ? "bg-primary/10 font-medium text-foreground ring-1 ring-inset ring-primary/40" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
            )}>
            <span className="flex min-w-0 items-center gap-2">
              <Globe className="size-3.5 shrink-0 opacity-70" aria-hidden="true" />
              <span className="truncate">Global USER.md</span>
            </span>
            {home.snapshot?.globalUserContent.trim() && <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />}
          </button>
          <button type="button" role="tab" aria-selected={selected === "daily-logs"} onClick={() => switchTab("daily-logs")}
            className={cn(
              "flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs transition-colors",
              selected === "daily-logs" ? "bg-primary/10 font-medium text-foreground ring-1 ring-inset ring-primary/40" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
            )}>
            <span className="flex min-w-0 items-center gap-2">
              <CalendarDays className="size-3.5 shrink-0 opacity-70" aria-hidden="true" />
              <span className="truncate">Daily logs</span>
            </span>
            <span className="text-[11px] tabular-nums text-muted-foreground">{home.snapshot?.dailyLogs.length ?? 0}</span>
          </button>
          <button type="button" role="tab" aria-selected={selected === "knowledge"} onClick={() => switchTab("knowledge")}
            className={cn(
              "flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs transition-colors",
              selected === "knowledge" ? "bg-primary/10 font-medium text-foreground ring-1 ring-inset ring-primary/40" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
            )}>
            <span className="flex min-w-0 items-center gap-2">
              <BookOpen className="size-3.5 shrink-0 opacity-70" aria-hidden="true" />
              <span className="truncate">Knowledge</span>
            </span>
            <span className="text-[11px] tabular-nums text-muted-foreground">{home.snapshot?.knowledge.length ?? 0}</span>
          </button>
        </div>
        <div className="min-w-0">{editorPane}</div>
      </div>
    ) : (
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Bot home files">
          {BOT_HOME_FILES.map((name) => {
            const state = home.snapshot?.files.find((entry) => entry.name === name);
            return <button key={name} type="button" role="tab" aria-selected={selected === name}
              onClick={() => switchTab(name)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition-colors",
                selected === name ? "border-primary bg-primary/10 font-medium text-foreground" : "border-border bg-background/60 text-muted-foreground hover:text-foreground"
              )}>
              <span>{name}</span>
              {state?.exists && <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />}
            </button>;
          })}
          <button type="button" role="tab" aria-selected={selected === "global-user"} onClick={() => switchTab("global-user")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition-colors",
              selected === "global-user" ? "border-primary bg-primary/10 font-medium text-foreground" : "border-border bg-background/60 text-muted-foreground hover:text-foreground"
            )}>
            Global USER.md
          </button>
          <button type="button" role="tab" aria-selected={selected === "daily-logs"} onClick={() => switchTab("daily-logs")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition-colors",
              selected === "daily-logs" ? "border-primary bg-primary/10 font-medium text-foreground" : "border-border bg-background/60 text-muted-foreground hover:text-foreground"
            )}>
            Daily logs ({home.snapshot?.dailyLogs.length ?? 0})
          </button>
          <button type="button" role="tab" aria-selected={selected === "knowledge"} onClick={() => switchTab("knowledge")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition-colors",
              selected === "knowledge" ? "border-primary bg-primary/10 font-medium text-foreground" : "border-border bg-background/60 text-muted-foreground hover:text-foreground"
            )}>
            Knowledge ({home.snapshot?.knowledge.length ?? 0})
          </button>
        </div>
        {editorPane}
      </div>
    )}

    {home.error && <p role="alert" className="text-xs text-destructive">{home.error}</p>}
  </div>;
}
