import { noraSystemClient } from "@/components/app/clients/noraSystemClient";
import { ReleaseNotesHero } from "@/components/app/dialogs/about/ReleaseNotesHero";
import { parseReleaseNotesMarkdown } from "@/components/app/logic/releaseNotes";
import { MarkdownRenderer } from "@/components/app/shared/MarkdownRenderer";
import type { ReleaseNotesDialogProps, ReleaseNotesSectionKind } from "@/components/app/types/releaseNotes.types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { APP_VERSION } from "@shared/appMeta";
import { ChevronDown, FileText, Plus, SlidersHorizontal, Wrench } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

function getSectionIcon(kind: ReleaseNotesSectionKind) {
  switch (kind) {
    case "features":
      return Plus;
    case "improvements":
      return SlidersHorizontal;
    case "fixes":
      return Wrench;
    default:
      return FileText;
  }
}

export function ReleaseNotesDialog({ releaseNotes, subtitle }: ReleaseNotesDialogProps) {
  const close = (): void => releaseNotes.setOpen(false);
  const displayVersion = releaseNotes.notes.version || APP_VERSION;
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!releaseNotes.open) {
      setExpandedSections({});
    }
  }, [releaseNotes.open]);

  const parsed = useMemo(
    () => parseReleaseNotesMarkdown(releaseNotes.notes.markdown),
    [releaseNotes.notes.markdown]
  );

  const toggleSection = (title: string): void => {
    setExpandedSections((current) => ({
      ...current,
      [title]: !current[title]
    }));
  };

  const openExternalLink = (href: string): void => {
    void noraSystemClient.openExternalUrl(href);
  };

  return (
    <Dialog open={releaseNotes.open} onOpenChange={releaseNotes.setOpen}>
      <DialogContent className="max-w-[680px]">
        <ReleaseNotesHero
          version={displayVersion}
          subtitle={subtitle}
          sections={parsed.sections}
          onClose={close}
        />
        <DialogBody className="space-y-4 pt-5">
          {parsed.sections.length > 0 ? (
            <div className="space-y-2.5">
              {parsed.sections.map((section) => {
                const SectionIcon = getSectionIcon(section.kind);
                const isExpanded = Boolean(expandedSections[section.title]);
                return (
                  <section
                    key={section.title}
                    className="overflow-hidden rounded-lg border border-border/60 bg-muted/20"
                  >
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => toggleSection(section.title)}
                      className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <SectionIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span className="flex-1 text-sm font-medium text-foreground">{section.title}</span>
                      <span className="rounded-full bg-muted/70 px-2 py-0.5 text-xs font-medium text-muted-foreground">
                        {section.items.length}
                      </span>
                      <ChevronDown
                        className={isExpanded
                          ? "size-4 shrink-0 rotate-180 text-muted-foreground transition-transform"
                          : "size-4 shrink-0 text-muted-foreground transition-transform"}
                        aria-hidden="true"
                      />
                    </button>
                    {isExpanded ? (
                      <ul className="space-y-2 border-t border-border/60 px-3.5 py-3">
                        {section.items.map((item, index) => (
                          <li key={`${section.title}-${index}`} className="flex items-start gap-2.5 text-sm leading-6 text-foreground">
                            <span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-muted-foreground/60" aria-hidden="true" />
                            <MarkdownRenderer
                              className="min-w-0 flex-1 [&_p]:mt-0 [&_p]:leading-6"
                              onLinkClick={openExternalLink}
                            >
                              {item}
                            </MarkdownRenderer>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </section>
                );
              })}
            </div>
          ) : parsed.fallbackMarkdown ? (
            <MarkdownRenderer className="max-w-none" onLinkClick={openExternalLink}>
              {parsed.fallbackMarkdown}
            </MarkdownRenderer>
          ) : (
            <div className="py-6 text-sm text-muted-foreground">
              No release notes are available for this version.
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
