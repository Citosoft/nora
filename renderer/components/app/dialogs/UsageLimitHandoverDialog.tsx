import { useEffect, useId, useMemo, useState } from "react";
import { AlertTriangle, ArrowRightLeft, LoaderCircle } from "lucide-react";
import { modelName } from "@shared/providers/modelName";
import { formatProfileLabel, PERSONAL_PROFILE_ID } from "@shared/providers/providerInstances";
import { threadPreferences } from "@shared/personalization/threads";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { ProviderOptionLabel } from "@/components/app/panels/settings/ProviderOptionLabel";
import { executionFailureMessage } from "@/components/app/logic/executionFailureMessage";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { checkoutModelCatalog, nativeProviderKey } from "@/components/app/logic/modelCatalogStore";
import { getKnownProviderConnection } from "@/components/app/logic/providerConnectionStore";
import { defaultHandoverModelId, resolveHandoverBinding } from "@/components/app/logic/usageLimitHandover";
import type { ModelCatalogState } from "@/components/app/types/modelPicker.types";
import type { UsageLimitHandoverDialogProps } from "@/components/app/types/usageLimitHandover.types";

function isCatalogReady(state: ModelCatalogState): boolean {
  return state.status === "available" && state.catalog.authentication !== "required" && state.catalog.models.length > 0;
}

export function UsageLimitHandoverDialog({
  open,
  failure,
  currentProvider,
  alternatives,
  allProviders,
  state,
  workspace,
  client,
  onDismiss,
  onHandover,
  onOpenProviderSettings
}: UsageLimitHandoverDialogProps) {
  const store = useMemo(() => checkoutModelCatalog({ client, workspace: workspace.workspace }), [client, workspace.workspace]);
  const [catalogVersion, setCatalogVersion] = useState(0);
  const [selectedProviderKey, setSelectedProviderKey] = useState<string>("");
  const [userPickedProvider, setUserPickedProvider] = useState(false);
  const [selectedModelId, setSelectedModelId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const providerSelectId = useId();
  const modelSelectId = useId();

  useEffect(() => {
    if (!open) return;
    return store.subscribe(() => setCatalogVersion((version) => version + 1));
  }, [open, store]);

  useEffect(() => {
    if (!open) return;
    for (const provider of alternatives) {
      void store.load(provider);
    }
  }, [open, alternatives, store]);

  useEffect(() => {
    if (!open) {
      setSubmitting(false);
      setError(null);
      setUserPickedProvider(false);
      setSelectedModelId(null);
      return;
    }
    setError(null);
    setUserPickedProvider(false);
    setSelectedModelId(null);
    setSelectedProviderKey((current) => {
      if (current && alternatives.some((entry) => nativeProviderKey(entry) === current)) return current;
      const firstReady = alternatives.find((entry) => isCatalogReady(store.get(nativeProviderKey(entry))));
      const initial = firstReady ?? alternatives[0];
      return initial ? nativeProviderKey(initial) : "";
    });
  }, [open, alternatives, store]);

  // If the initially selected provider turns out unavailable or signed out, auto-select the first ready alternative unless the user picked manually.
  useEffect(() => {
    if (!open || userPickedProvider || !selectedProviderKey) return;
    const currentCatalog = store.get(selectedProviderKey);
    if (currentCatalog.status === "idle" || currentCatalog.status === "loading" || isCatalogReady(currentCatalog)) return;
    const readyAlternative = alternatives.find((entry) => isCatalogReady(store.get(nativeProviderKey(entry))));
    if (readyAlternative) {
      setSelectedProviderKey(nativeProviderKey(readyAlternative));
      setSelectedModelId(null);
    }
  }, [open, userPickedProvider, selectedProviderKey, alternatives, store, catalogVersion]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (!event.defaultPrevented && event.key === "Escape" && !submitting) {
        onDismiss();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, submitting, onDismiss]);

  const defaults = state.personalization.threadModel ?? null;
  const favorites = state.personalization.favoriteModels ?? [];
  const subagentDefault = threadPreferences(state.personalization).subagentModel;

  const selectedProvider = useMemo(
    () => alternatives.find((entry) => nativeProviderKey(entry) === selectedProviderKey) ?? alternatives[0] ?? null,
    [alternatives, selectedProviderKey]
  );

  const activeProviderKey = selectedProvider ? nativeProviderKey(selectedProvider) : "";
  const selectedCatalog = selectedProvider ? store.get(activeProviderKey) : ({ status: "idle" } as const);
  const selectedConnection = selectedCatalog.status === "available"
    ? selectedCatalog.catalog.connection
    : selectedProvider ? getKnownProviderConnection(selectedProvider.kind, selectedProvider.instanceId) : undefined;
  const effectiveModelId = selectedModelId ?? defaultHandoverModelId(selectedCatalog, selectedProvider, defaults, favorites);
  const resolution = useMemo(
    () =>
      resolveHandoverBinding({
        provider: selectedProvider,
        catalog: selectedCatalog,
        currentProvider,
        modelId: selectedModelId,
        defaults,
        favorites,
        subagentDefault
      }),
    [selectedProvider, selectedCatalog, currentProvider, selectedModelId, defaults, favorites, subagentDefault, catalogVersion]
  );

  const hasMultipleProfiles = useMemo(
    () => new Set(allProviders.map((entry) => entry.instanceId)).size > 1,
    [allProviders]
  );

  const handleContinue = (): void => {
    if (submitting || resolution.status !== "ready") return;
    setSubmitting(true);
    setError(null);
    void onHandover(resolution.binding)
      .catch((cause: unknown) => {
        setError(readIpcErrorMessage(cause, "Could not hand over to the selected provider."));
      })
      .finally(() => {
        setSubmitting(false);
      });
  };

  const failureText = failure ? executionFailureMessage(failure) : "Usage limit reached.";
  const dismissLabel = failure?.resetsAt ? "Wait for reset" : "Not now";
  const loadingModels = Boolean(selectedProvider && (selectedCatalog.status === "idle" || selectedCatalog.status === "loading"));
  const availableModels = selectedCatalog.status === "available" && selectedCatalog.catalog.authentication !== "required"
    ? selectedCatalog.catalog.models
    : [];

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen && !submitting) onDismiss(); }}>
      <DialogContent
        className="w-[min(460px,calc(100vw-2rem))]"
        onClose={submitting ? undefined : onDismiss}
        headerTitle={
          <span className="flex items-center gap-2 text-base">
            <ArrowRightLeft className="size-4 shrink-0 text-primary" aria-hidden="true" />
            Continue with another provider?
          </span>
        }
      >
        <DialogBody className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-start gap-2 rounded-md border border-destructive/25 bg-destructive/5 px-3 py-2.5 text-sm text-foreground">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
              <p className="min-w-0 flex-1">{failureText}</p>
            </div>
            <DialogDescription>
              Hand this thread over to another provider with saved context and continue where it left off.
            </DialogDescription>
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <label htmlFor={providerSelectId} className="text-xs font-medium text-muted-foreground">
                Provider
              </label>
              <Select
                id={providerSelectId}
                aria-label="Choose a provider to hand over to"
                className="h-9 w-full text-sm"
                value={activeProviderKey}
                disabled={submitting || !alternatives.length}
                onChange={(event) => {
                  const nextKey = event.target.value;
                  if (!nextKey) return;
                  setUserPickedProvider(true);
                  setSelectedProviderKey(nextKey);
                  setSelectedModelId(null);
                  setError(null);
                }}
              >
                {alternatives.map((provider) => {
                  const key = nativeProviderKey(provider);
                  const catalog = store.get(key);
                  const connection = catalog.status === "available"
                    ? catalog.catalog.connection
                    : getKnownProviderConnection(provider.kind, provider.instanceId);
                  const showProfile = hasMultipleProfiles && (
                    provider.instanceId !== PERSONAL_PROFILE_ID
                    || allProviders.filter((entry) => entry.kind === provider.kind).length > 1
                  );
                  const optionLabel = showProfile
                    ? `${provider.label} · ${formatProfileLabel(provider.instanceId)}`
                    : provider.label;
                  return (
                    <option key={key} value={key}>
                      <ProviderOptionLabel kind={provider.kind} label={optionLabel} connection={connection} />
                    </option>
                  );
                })}
              </Select>
            </div>

            {selectedProvider && (loadingModels || availableModels.length > 0) && (
              <div className="space-y-1.5">
                <label htmlFor={modelSelectId} className="text-xs font-medium text-muted-foreground">
                  Model
                </label>
                {loadingModels ? (
                  <div
                    role="status"
                    aria-busy="true"
                    className="flex h-9 items-center gap-2 rounded-md border border-border/70 bg-muted/30 px-3 text-sm text-muted-foreground"
                  >
                    <LoaderCircle className="size-3.5 animate-spin shrink-0" aria-hidden="true" />
                    <span>Loading models…</span>
                  </div>
                ) : (
                  <Select
                    id={modelSelectId}
                    aria-label="Choose model"
                    className="h-9 w-full text-sm"
                    value={effectiveModelId ?? ""}
                    disabled={submitting}
                    onChange={(event) => {
                      setSelectedModelId(event.target.value || null);
                      setError(null);
                    }}
                  >
                    {availableModels.map((model) => (
                      <option key={model.id} value={model.id}>
                        <ProviderOptionLabel
                          kind={selectedProvider.kind}
                          label={model.name || modelName(model.id, selectedProvider.kind)}
                          connection={selectedConnection}
                        />
                      </option>
                    ))}
                  </Select>
                )}
              </div>
            )}
          </div>

          {resolution.status === "blocked" && resolution.message && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/70 bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              <p className="min-w-0 flex-1">{resolution.message}</p>
              {onOpenProviderSettings && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 shrink-0 text-xs"
                  onClick={() => {
                    onDismiss();
                    onOpenProviderSettings();
                  }}
                >
                  Open Providers
                </Button>
              )}
            </div>
          )}

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onDismiss} disabled={submitting}>
            {dismissLabel}
          </Button>
          <Button
            type="button"
            onClick={handleContinue}
            disabled={submitting || resolution.status !== "ready"}
          >
            {submitting && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
            {selectedProvider ? `Continue with ${selectedProvider.label}` : "Continue"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
