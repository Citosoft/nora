import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";
import { AgentSignInDialog } from "@/components/app/dialogs/AgentSignInDialog";
import { useRemoteHost } from "@/components/app/hooks/useRemoteHost";
import { modelName } from "@shared/providers/modelName";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { ChevronDown, RefreshCw, Star, Users, X } from "lucide-react";
import { formatProfileLabel, PERSONAL_PROFILE_ID } from "@shared/providers/providerInstances";
import { isFavoriteModel } from "@shared/personalization/favoriteModels";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { AgentToolIcon } from "@/components/app/shared/Tooling";
import { useNativeModelCatalog } from "@/components/app/hooks/useNativeModelCatalog";
import { useFavoriteModels } from "@/components/app/hooks/useFavoriteModels";
import { useOpenProviderSettings } from "@/components/app/hooks/useOpenProviderSettings";
import { providerDisplayName } from "@/components/app/logic/favoriteModelRows";
import { nativeProviderKey } from "@/components/app/logic/modelCatalogStore";
import { getKnownProviderConnection } from "@/components/app/logic/providerConnectionStore";
import { bindingChangeHint } from "@/components/app/logic/modelBinding";
import type { ModelPopoverProps } from "@/components/app/types/modelPicker.types";
import { NativeFavoriteModelList } from "./NativeFavoriteModelList";
import { NativeModelList } from "./NativeModelList";
import { NativeSubagentModelOption } from "./NativeSubagentModelOption";

/** Browsing key for the Favourites tab; provider keys are JSON arrays, so it can never collide with one. */
const FAVORITES_VIEW = "favorites";
const MODEL_OPTION = "[data-model-option]:not(:disabled)";

export function NativeModelPopover({ providers, disabledProviderKinds, store, selectedConnection, selectedProvider, selectedModel, selectedModelId, locked, lockReason, settings, openTrigger, onSelect, continuation }: ModelPopoverProps) {
  const [open, setOpen] = useState(false);
  const [browsingKey, setBrowsingKey] = useState<string | null>(null);
  const [browsingProfileId, setBrowsingProfileId] = useState<string>(() => selectedProvider?.instanceId ?? PERSONAL_PROFILE_ID);
  const profileIds = Array.from(new Set(providers.map((entry) => entry.instanceId)));
  const hasMultipleProfiles = profileIds.length > 1;
  const activeProfileId = profileIds.includes(browsingProfileId) ? browsingProfileId : (profileIds[0] ?? PERSONAL_PROFILE_ID);
  const visibleProviders = hasMultipleProfiles
    ? providers.filter((entry) => entry.instanceId === activeProfileId)
    : providers;
  const selectedKey = selectedProvider ? nativeProviderKey(selectedProvider) : null;
  const favorites = useFavoriteModels();
  const openProviderSettings = useOpenProviderSettings();
  const remoteHost = useRemoteHost();
  const [signingIn, setSigningIn] = useState<NativeProvider | null>(null);
  const showingFavorites = browsingKey === FAVORITES_VIEW;
  const browsed = showingFavorites
    ? null
    : visibleProviders.find((provider) => nativeProviderKey(provider) === browsingKey) ?? visibleProviders[0] ?? providers[0] ?? null;
  const selectedIsFavorite = !!selectedProvider && !!selectedModelId && !disabledProviderKinds?.has(selectedProvider.kind)
    && isFavoriteModel(favorites.models, { kind: selectedProvider.kind, instanceId: selectedProvider.instanceId, model: selectedModelId });
  useEffect(() => {
    if (!openTrigger || locked) return;
    setBrowsingProfileId(selectedProvider?.instanceId ?? PERSONAL_PROFILE_ID);
    setBrowsingKey(selectedIsFavorite ? FAVORITES_VIEW : selectedKey);
    setOpen(true);
  }, [openTrigger]);
  const catalog = useNativeModelCatalog(store, browsed, open);
  const providerFocus = useRef<HTMLButtonElement>(null);
  const headingId = useId();
  const browsingSelected = showingFavorites ? selectedIsFavorite : !!browsed && nativeProviderKey(browsed) === selectedKey;
  const modelLabel = selectedModel?.name || (selectedModelId ? modelName(selectedModelId, selectedProvider?.kind) : "Choose model");
  const subagentLabel = settings.subagentModel
    ? settings.catalog?.models.find((model) => model.id === settings.subagentModel)?.name || modelName(settings.subagentModel, selectedProvider?.kind) : null;
  const isOpen = !locked && open;
  const railKeys = [FAVORITES_VIEW, ...visibleProviders.map((provider) => nativeProviderKey(provider))];
  const currentRailKey = showingFavorites ? FAVORITES_VIEW : browsed ? nativeProviderKey(browsed) : FAVORITES_VIEW;
  const cycleRail = (delta: number): void => {
    if (!railKeys.length) return;
    const index = railKeys.indexOf(currentRailKey);
    const nextIndex = ((index === -1 ? 0 : index) + delta + railKeys.length) % railKeys.length;
    setBrowsingKey(railKeys[nextIndex] ?? FAVORITES_VIEW);
  };
  const selectProfile = (nextProfileId: string): void => {
    setBrowsingProfileId(nextProfileId);
    const nextProviders = providers.filter((entry) => entry.instanceId === nextProfileId);
    const sameKindMatch = browsed ? nextProviders.find((entry) => entry.kind === browsed.kind) : null;
    const nextTarget = sameKindMatch ?? nextProviders[0];
    if (nextTarget) setBrowsingKey(nativeProviderKey(nextTarget));
  };
  const onPopoverKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === "ArrowLeft" || (event.key === "ArrowUp" && (event.metaKey || event.ctrlKey) && event.shiftKey)) {
      event.preventDefault();
      cycleRail(-1);
    } else if (event.key === "ArrowRight" || (event.key === "ArrowDown" && (event.metaKey || event.ctrlKey) && event.shiftKey)) {
      event.preventDefault();
      cycleRail(1);
    } else if ((event.key === "ArrowDown" || event.key === "ArrowUp") && !event.metaKey && !event.ctrlKey && !event.altKey) {
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest('[role="combobox"], [role="listbox"], select, input, textarea')) return;
      const options = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>(MODEL_OPTION));
      if (!options.length) return;
      event.preventDefault();
      const index = options.findIndex((option) => option === document.activeElement);
      if (index === -1) {
        const current = options.find((option) => option.getAttribute("aria-pressed") === "true");
        (current ?? (event.key === "ArrowDown" ? options[0] : options[options.length - 1]))?.focus();
      } else {
        const next = event.key === "ArrowDown" ? (index + 1) % options.length : (index - 1 + options.length) % options.length;
        options[next]?.focus();
      }
    }
  };
  const selectedProfileBadge = hasMultipleProfiles && selectedProvider && selectedProvider.instanceId !== PERSONAL_PROFILE_ID
    ? formatProfileLabel(selectedProvider.instanceId) : null;
  const lockedHint = lockReason ?? "available once the current turn finishes";
  return <><Popover open={isOpen} onOpenChange={(value) => { if (locked) { setOpen(false); return; } if (value) { setBrowsingProfileId(selectedProvider?.instanceId ?? PERSONAL_PROFILE_ID); setBrowsingKey(selectedIsFavorite ? FAVORITES_VIEW : selectedKey); } setOpen(value); }}>
    <PopoverTrigger asChild><Button type="button" size="sm" variant="ghost" disabled={locked}
      aria-label={`Choose provider and model: ${modelLabel}${selectedProfileBadge ? ` (${selectedProfileBadge})` : ""}${subagentLabel ? `; Subagents: ${subagentLabel}` : ""}${locked ? ` (${lockedHint})` : ""}`}
      title={locked ? `${modelLabel} — ${lockedHint}` : selectedProfileBadge ? `${modelLabel} · ${selectedProfileBadge}` : modelLabel}
      className="h-auto min-h-8 max-w-full gap-2 px-2 py-1 font-normal disabled:cursor-default disabled:opacity-75">
      {selectedProvider && <AgentToolIcon connection={selectedConnection} toolId={selectedProvider.kind} label="" className="size-4" />}
      <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <span className="min-w-0 truncate" title={modelLabel}>{modelLabel}</span>
        {selectedProfileBadge && <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">{selectedProfileBadge}</span>}
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-muted-foreground">
          {subagentLabel && <span className="inline-flex min-w-0 items-center gap-1" title={`Subagents: ${subagentLabel}`}>
            <Users className="size-3 shrink-0" aria-hidden="true" /><span className="truncate">{subagentLabel}</span>
          </span>}
        </span>
      </span>
      {!locked && <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />}
    </Button></PopoverTrigger>
    <PopoverContent side="top" align="start" aria-labelledby={headingId} onKeyDown={onPopoverKeyDown} className="flex max-h-[var(--radix-popover-content-available-height)] w-[min(28rem,calc(100vw-1.5rem))] flex-col overflow-hidden bg-popover p-0"
      onOpenAutoFocus={(event) => { if (providerFocus.current) { event.preventDefault(); providerFocus.current.focus(); } }}>
      <header className="flex shrink-0 items-center justify-between gap-2 border-b px-4 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <h2 id={headingId} className="shrink-0 text-[12px] font-medium">Model settings</h2>
          {hasMultipleProfiles && (
            <div role="tablist" aria-label="Account profile" className="inline-flex items-center rounded-md border border-border/70 bg-muted/40 p-0.5">
              {profileIds.map((id) => {
                const active = id === activeProfileId;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => selectProfile(id)}
                    className={`rounded px-2 py-0.5 text-[11px] font-medium transition ${active ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    {formatProfileLabel(id)}
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <Button type="button" size="icon" variant="ghost" className="size-7 shrink-0" aria-label="Close model picker" onClick={() => setOpen(false)}><X className="size-3.5" /></Button>
      </header>
      <div className="grid h-44 min-h-0 grid-cols-[3.25rem_minmax(0,1fr)]">
        <nav aria-label="Providers" className="scrollbar-none flex max-h-80 flex-col items-center gap-1.5 overflow-y-auto border-r bg-muted/40 px-1.5 py-2.5">
          <Button ref={showingFavorites ? providerFocus : undefined} type="button" size="icon" variant="ghost" aria-pressed={showingFavorites}
            aria-label="Favourite models" tooltip="Favourites"
            className={`size-9 shrink-0 rounded-md border ${showingFavorites ? "border-border bg-background shadow-sm" : "border-transparent"}`}
            onClick={() => setBrowsingKey(FAVORITES_VIEW)}>
            <Star className={`size-4 ${favorites.models.length ? "fill-amber-500 text-amber-500" : "text-muted-foreground"}`} aria-hidden="true" />
          </Button>
          {visibleProviders.map((provider) => {
            const key = nativeProviderKey(provider);
            const cachedCatalog = store.get(key);
            const connection = cachedCatalog.status === "available"
              ? cachedCatalog.catalog.connection
              : getKnownProviderConnection(provider.kind, provider.instanceId);
            const active = browsed && key === nativeProviderKey(browsed);
            return <Button key={key} ref={active ? providerFocus : undefined} type="button" size="icon" variant="ghost" aria-pressed={!!active}
              aria-label={`${provider.label} (${formatProfileLabel(provider.instanceId)})`} tooltip={`${provider.label} · ${formatProfileLabel(provider.instanceId)}`}
              className={`relative size-9 shrink-0 rounded-md border ${active ? "border-border bg-background shadow-sm" : "border-transparent"}`}
              onClick={() => setBrowsingKey(key)}>
              <AgentToolIcon connection={connection} toolId={provider.kind} label="" className="size-5" />
            </Button>;
          })}
        </nav>
        <section aria-label="Available models" className="flex min-h-0 min-w-0 flex-col p-2.5">
          <p className="break-words px-3 pb-2 pt-1 text-xs text-muted-foreground" aria-live="polite">{showingFavorites ? "Favourites" : browsed ? providerDisplayName(browsed, providers) : "Providers"}</p>
          <div className="scrollbar-none min-h-0 overflow-y-auto">{showingFavorites
            ? <NativeFavoriteModelList providers={providers} disabledProviderKinds={disabledProviderKinds} store={store} selectedProviderKey={selectedKey} selectedModelId={selectedModel?.id ?? selectedModelId}
              locked={locked} favorites={favorites} onSelect={(provider, model) => { if (!locked) { onSelect(provider, model); setOpen(false); } }} />
            : <NativeModelList provider={browsed} state={catalog} selectedProviderKey={selectedKey} selectedModelId={selectedModel?.id ?? selectedModelId}
              locked={locked} favorites={favorites} onSelect={(model) => { if (!browsed || locked) return; onSelect(browsed, model); setOpen(false); }}
              onOpenProviderSettings={openProviderSettings ? () => { setOpen(false); openProviderSettings(); } : undefined}
              onRemoteSignIn={remoteHost && browsed ? () => { setOpen(false); setSigningIn(browsed); } : undefined} />}</div>
          {favorites.error && <p role="alert" className="px-3 pt-2 text-xs text-destructive">{favorites.error}</p>}
        </section>
      </div>
      {browsingSelected && settings.catalog?.capabilities.subagentModel && <div className="shrink-0 border-t bg-muted/20 px-4 py-3">
        <NativeSubagentModelOption models={settings.catalog.models} value={settings.subagentModel}
          disabled={locked || !selectedModel || settings.catalog.authentication === "required"} onChange={settings.onSubagentModel} />
      </div>}
      <footer className="flex shrink-0 items-center justify-between gap-3 border-t px-3 py-2 text-xs text-muted-foreground"><span>{bindingChangeHint(locked, !!continuation)}</span>
        <div className="flex shrink-0 items-center gap-1">{browsed && <Button type="button" size="sm" variant="ghost" disabled={catalog.status === "loading"} onClick={() => void store.load(browsed, true)} aria-label="Refresh provider models"><RefreshCw className="size-3.5" aria-hidden="true" />Refresh</Button>}
          <Button type="button" size="sm" onClick={() => setOpen(false)}>Done</Button></div></footer>
    </PopoverContent>
  </Popover>
    {remoteHost && signingIn && <AgentSignInDialog computer={remoteHost} agent={signingIn} onClose={() => setSigningIn(null)} />}
  </>;
}
