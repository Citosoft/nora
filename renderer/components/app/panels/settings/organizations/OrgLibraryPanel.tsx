import { useMemo, useState } from "react";
import { Bot, Check, Download, LayoutGrid, MoreHorizontal, Repeat2, Search, Trash2, Upload } from "lucide-react";
import { useNoraConnectors } from "@/components/app/hooks/useNoraConnectors";
import { useOrganizationPorts } from "@/components/app/hooks/useOrganizationPorts";
import { libraryKindLabel } from "@/components/app/logic/organizations/activityPresentation";
import { resolveMemberName } from "@/components/app/logic/organizations/orgSelection";
import { SettingsCard } from "@/components/app/panels/settings/settingsUi";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PopoverMenu, PopoverMenuItem } from "@/components/ui/popover-menu";
import type { OrgLibraryFilter, OrgLibraryPanelProps } from "@/components/app/types/organizations.types";
import { CONNECTOR_GALLERY, galleryEntryForUrl } from "@shared/connectors/gallery";
import { roleAllows } from "@shared/org-server/roles";
import type { LibraryItem, LibraryKind } from "@shared/types/org-server/library.types";
import { OrgInstallDialog } from "./OrgInstallDialog";
import { OrgPublishDialog } from "./OrgPublishDialog";

const FILTERS: readonly { id: OrgLibraryFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "bot", label: "Bots" },
  { id: "workflow", label: "Workflows" },
  { id: "app", label: "Apps" }
];

function kindIcon(kind: LibraryKind) {
  switch (kind) {
    case "bot": return Bot;
    case "workflow": return Repeat2;
    case "app": return LayoutGrid;
  }
}

export function OrgLibraryPanel({ selected, detail, items, onRefresh }: OrgLibraryPanelProps) {
  const { run } = useOrganizationPorts();
  const { connectors } = useNoraConnectors();
  const [filter, setFilter] = useState<OrgLibraryFilter>("all");
  const [query, setQuery] = useState("");
  const [publishOpen, setPublishOpen] = useState(false);
  const [installingItem, setInstallingItem] = useState<LibraryItem | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canPublish = roleAllows(detail.you.role, "library.publish");
  const canModerate = roleAllows(detail.you.role, "library.moderate");

  const connectedGalleryIds = useMemo(() => {
    const ids = new Set<string>();
    for (const connector of connectors ?? []) {
      if (!connector.enabled) continue;
      const galleryId = galleryEntryForUrl(connector.url)?.id;
      if (galleryId) ids.add(galleryId);
    }
    return ids;
  }, [connectors]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter !== "all" && item.kind !== filter) return false;
      if (!needle) return true;
      return item.name.toLowerCase().includes(needle) || item.description.toLowerCase().includes(needle);
    });
  }, [items, filter, query]);

  const removeItem = async (item: LibraryItem): Promise<void> => {
    if (!window.confirm(`Remove "${item.name}" from ${detail.org.name}'s library? Members who already installed it keep their local copy.`)) {
      return;
    }
    setRemovingId(item.id);
    setError(null);
    const outcome = await run(selected.server, { kind: "remove-library-item", orgId: selected.org.id, itemId: item.id });
    setRemovingId(null);
    if (!outcome.ok) {
      setError(outcome.message);
      return;
    }
    await onRefresh();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-border/70 bg-muted/40 p-0.5" role="group" aria-label="Filter library by kind">
            {FILTERS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                aria-pressed={filter === entry.id}
                onClick={() => setFilter(entry.id)}
                className={[
                  "rounded-sm px-2.5 py-1 text-xs font-medium transition",
                  filter === entry.id
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                ].join(" ")}
              >
                {entry.label}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              type="search"
              value={query}
              placeholder="Filter library"
              aria-label="Filter library"
              className="h-8 w-48 pl-8 text-xs"
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        </div>
        {canPublish ? (
          <Button type="button" size="sm" className="gap-1.5" onClick={() => setPublishOpen(true)}>
            <Upload className="size-3.5" aria-hidden="true" />
            Publish item
          </Button>
        ) : null}
      </div>

      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}

      {filtered.length === 0 ? (
        <SettingsCard label="Shared library">
          <div className="px-5 py-8 text-center text-sm text-muted-foreground">
            {items.length === 0
              ? canPublish
                ? "Your organisation's library is empty. Publish a bot, workflow or app for teammates to install with their own connections."
                : "Nothing has been published to this organisation's library yet."
              : "No library items match that filter."}
          </div>
        </SettingsCard>
      ) : (
        <SettingsCard label="Shared library">
          <ul className="divide-y divide-border/60">
            {filtered.map((item) => {
              const Icon = kindIcon(item.kind);
              const publisherName = resolveMemberName(item.publisherId, detail.members);
              const canRemove = canModerate || item.publisherId === detail.you.userId;
              const isUpToDate = item.installedVersion !== null && item.installedVersion >= item.latestVersion;
              const hasUpdate = item.installedVersion !== null && item.installedVersion < item.latestVersion;

              return (
                <li key={item.id} className="flex items-start justify-between gap-4 px-5 py-4">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-foreground">
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-medium text-foreground">{item.name}</span>
                        <Badge variant="outline" className="text-[11px] font-normal">{libraryKindLabel(item.kind)}</Badge>
                        <Badge variant="secondary" className="text-[11px] font-normal">v{item.latestVersion}</Badge>
                        {isUpToDate ? (
                          <Badge variant="secondary" className="gap-1 text-[11px] font-normal text-emerald-700 dark:text-emerald-400">
                            <Check className="size-3" aria-hidden="true" />
                            Installed
                          </Badge>
                        ) : null}
                        {hasUpdate ? (
                          <Badge variant="default" className="text-[11px] font-normal">
                            Update available (v{item.installedVersion} → v{item.latestVersion})
                          </Badge>
                        ) : null}
                      </div>
                      {item.description ? (
                        <p className="text-xs leading-5 text-muted-foreground">{item.description}</p>
                      ) : null}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span>Published by {publisherName}</span>
                        <span>{item.installCount === 1 ? "1 install" : `${item.installCount} installs`}</span>
                        {item.requirements.connectors.length > 0 ? (
                          <span className="flex flex-wrap items-center gap-1">
                            <span>Needs:</span>
                            {item.requirements.connectors.map((galleryId) => {
                              const entry = CONNECTOR_GALLERY.find((candidate) => candidate.id === galleryId);
                              const connected = connectedGalleryIds.has(galleryId);
                              return (
                                <Badge
                                  key={galleryId}
                                  variant="outline"
                                  className={connected ? "border-emerald-500/40 text-[11px] text-emerald-700 dark:text-emerald-400" : "text-[11px]"}
                                >
                                  {entry?.name ?? galleryId}{connected ? " ✓" : ""}
                                </Badge>
                              );
                            })}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      type="button"
                      variant={isUpToDate ? "outline" : "default"}
                      size="sm"
                      className="gap-1.5"
                      onClick={() => setInstallingItem(item)}
                    >
                      <Download className="size-3.5" aria-hidden="true" />
                      {hasUpdate ? "Update" : isUpToDate ? "Reinstall" : "Install"}
                    </Button>
                    {canRemove ? (
                      <PopoverMenu
                        label={`Actions for ${item.name}`}
                        widthClassName="w-44"
                        trigger={
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-8 text-muted-foreground"
                            disabled={removingId === item.id}
                            aria-label={`More actions for ${item.name}`}
                          >
                            <MoreHorizontal className="size-4" aria-hidden="true" />
                          </Button>
                        }
                      >
                        <PopoverMenuItem destructive onSelect={() => void removeItem(item)}>
                          <Trash2 className="mr-2 size-3.5" aria-hidden="true" />
                          Remove from library
                        </PopoverMenuItem>
                      </PopoverMenu>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </SettingsCard>
      )}

      {publishOpen ? (
        <OrgPublishDialog
          open
          selected={selected}
          existingItems={items}
          onClose={() => setPublishOpen(false)}
          onPublished={onRefresh}
        />
      ) : null}

      {installingItem ? (
        <OrgInstallDialog
          key={`${installingItem.id}:v${installingItem.latestVersion}`}
          selected={selected}
          item={installingItem}
          onClose={() => setInstallingItem(null)}
          onInstalled={onRefresh}
        />
      ) : null}
    </div>
  );
}
