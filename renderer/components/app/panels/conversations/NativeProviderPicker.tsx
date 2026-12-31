import { useRemoteHost } from "@/components/app/hooks/useRemoteHost";
import { useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { sameProviderBinding } from "@shared/conversations/providerBinding";
import { describePendingProviderTransition } from "@shared/conversations/providerTransitionSummary";
import { checkoutModelCatalog, nativeProviderKey } from "@/components/app/logic/modelCatalogStore";
import { disabledProviderKinds, enabledNativeProviders } from "@/components/app/logic/enabledProviders";
import { inheritedModelId, inheritedPolicyId, inheritedReasoning, inheritedSubagentModel, inheritedNativeProvider, resolveModelBinding, selectedNativeModel } from "@/components/app/logic/modelBinding";
import { threadPreferences } from "@shared/personalization/threads";
import { permissionChoices } from "@/components/app/logic/permissionPosture";
import { PROVIDER_REASONING, reasoningChoices } from "@/components/app/logic/reasoningEffort";
import { useUsableProviders } from "@/components/app/hooks/useUsableProviders";
import { useNativeModelCatalog } from "@/components/app/hooks/useNativeModelCatalog";
import { useOpenProviderSettings } from "@/components/app/hooks/useOpenProviderSettings";
import { useOptionalSessionCenterPorts } from "@/components/app/hooks/useSessionCenterPorts";
import type { NativeProviderPickerProps } from "@/components/app/types/nativePanels.types";
import type { ModelChoice } from "@/components/app/types/modelPicker.types";
import { NativeModelPopover } from "./NativeModelPopover";
import { ComposerSettingPopover } from "./ComposerSettingPopover";
import { ProviderUsageWidget } from "./ProviderUsageWidget";
import { Button } from "@/components/ui/button";

export function NativeProviderPicker({ state, workspace, client, locked: current, initial, inheritedBinding = null, onBinding, onCapabilities, allowChange, lockReason, pickerTriggers }: NativeProviderPickerProps) {
  const providerSetup = useOptionalSessionCenterPorts()?.providerSetup;
  const remoteHost = useRemoteHost();
  const agentCatalog = providerSetup?.agentCatalog;
  const openProviderSettings = useOpenProviderSettings();
  const disabledKinds = useMemo(() => disabledProviderKinds(agentCatalog), [agentCatalog]);
  const enabledProviders = useMemo(() => enabledNativeProviders(state.providers, agentCatalog), [state.providers, agentCatalog]);
  const locked = current && !allowChange ? current : null;
  const saved = locked ?? initial ?? current;
  // An inherited choice follows the workspace's previous thread or configured default; an empty provider key and null model resolve it from the catalog.
  const [choice, setChoice] = useState<ModelChoice>(() => ({ providerKey: saved ? nativeProviderKey(saved) : "", modelId: saved?.model ?? null, inherited: !saved }));
  const defaults = state.personalization.threadModel ?? null;
  const defaultsKey = JSON.stringify({ defaults, inheritedBinding });
  const appliedDefaults = useRef(defaultsKey);
  const seed = initial ?? current;
  const [policy, setPolicy] = useState<string | null>(seed?.permissionPolicy ?? null);
  const [reasoning, setReasoning] = useState<string | null | undefined>(seed ? seed.reasoning : undefined);
  const [subagentModel, setSubagentModel] = useState<string | null | undefined>(seed ? seed.subagentModel ?? null : undefined);
  const store = useMemo(() => checkoutModelCatalog({ client, workspace: workspace.workspace }), [client, workspace.workspace]);
  const selectedKey = locked ? nativeProviderKey(locked) : choice.providerKey;
  const allowDisabledCurrent = !!current && selectedKey === nativeProviderKey(current);
  const selectableProvider = selectedKey ? enabledProviders.find((entry) => nativeProviderKey(entry) === selectedKey) ?? null : null;
  const currentProvider = allowDisabledCurrent ? state.providers.find((entry) => nativeProviderKey(entry) === selectedKey) ?? null : null;
  const mayRun = useUsableProviders(store);
  const inheritedProvider = useMemo(() => inheritedNativeProvider(enabledProviders, defaults, inheritedBinding, mayRun),
    [enabledProviders, defaults, inheritedBinding, mayRun]);
  const provider = selectedKey ? selectableProvider ?? currentProvider ?? (!current ? inheritedProvider : null) : inheritedProvider;
  const catalog = useNativeModelCatalog(store, provider);
  const modelId = locked?.model ?? choice.modelId ?? inheritedModelId(catalog, provider, defaults, inheritedBinding);
  const model = selectedNativeModel(catalog, modelId);
  const available = catalog.status === "available" ? catalog.catalog : null;
  const connection = locked ? locked.connection ?? "unknown" : available?.connection ?? "unknown";
  const defaultPolicyId = inheritedPolicyId(catalog, provider, inheritedBinding);
  const policyId = locked?.permissionPolicy ?? policy ?? defaultPolicyId;
  const effort = locked ? locked.reasoning : reasoning !== undefined ? reasoning : inheritedReasoning(catalog, provider, model, inheritedBinding);
  const agentModel = locked ? locked.subagentModel ?? null : subagentModel !== undefined ? subagentModel
    : inheritedSubagentModel(catalog, provider, threadPreferences(state.personalization).subagentModel, inheritedBinding);
  const usable = !!model && !!available && available.authentication !== "required";
  const policyChoices = useMemo(() => permissionChoices(available?.policies ?? []), [available]);
  const effortChoices = useMemo(() => available?.capabilities.reasoning ? reasoningChoices(model) : [], [available, model]);
  const resolution = useMemo(() => resolveModelBinding({ provider, catalog, modelId, policyId, reasoning: effort, subagentModel: agentModel, locked }),
    [provider, catalog, modelId, policyId, effort, agentModel, locked]);
  // Resolve inherited defaults once; a later catalog reorder must not silently change the model. A signed-out provider is not
  // settled on, so signing in to another one moves the draft there.
  const settled = usable || !choice.inherited;
  useEffect(() => {
    if (!locked && choice.modelId === null && provider && model && settled) setChoice((currentChoice) => ({ ...currentChoice, providerKey: nativeProviderKey(provider), modelId: model.id }));
  }, [locked, choice.modelId, provider, model, settled]);
  // A draft that never chose its own model follows a changed previous thread or default; explicit choices are kept.
  useEffect(() => {
    if (appliedDefaults.current === defaultsKey) return;
    appliedDefaults.current = defaultsKey;
    if (locked || !choice.inherited) return;
    setChoice({ providerKey: "", modelId: null, inherited: true });
    setPolicy(null); setReasoning(undefined); setSubagentModel(undefined);
  }, [defaultsKey, locked, choice.inherited]);
  // If a draft's selected provider is disabled in Settings, fall back to an enabled provider.
  useEffect(() => {
    if (locked || allowDisabledCurrent || !choice.providerKey || selectableProvider) return;
    setChoice({ providerKey: "", modelId: null, inherited: true });
    setPolicy(null); setReasoning(undefined); setSubagentModel(undefined);
  }, [locked, allowDisabledCurrent, choice.providerKey, selectableProvider]);
  const choose = (): void => {
    setChoice((currentChoice) => currentChoice.inherited ? { ...currentChoice, inherited: false } : currentChoice);
    if (policy === null && policyId) setPolicy(policyId);
    if (reasoning === undefined) setReasoning(effort);
    if (subagentModel === undefined) setSubagentModel(agentModel);
  };
  useEffect(() => {
    if (!locked && settled && policy === null && defaultPolicyId) setPolicy(defaultPolicyId);
  }, [locked, settled, policy, defaultPolicyId]);
  const origin = choice.inherited && !locked ? "inherited" : "chosen";
  useEffect(() => { onBinding(resolution.status === "ready" ? resolution.binding : null, origin); }, [resolution, origin, onBinding]);
  useEffect(() => { onCapabilities?.(available?.capabilities ?? null); }, [available, onCapabilities]);
  const pendingBinding = current && !locked && resolution.status === "ready" && !sameProviderBinding(current, resolution.binding)
    ? resolution.binding : null;
  const hasPendingChange = Boolean(pendingBinding || (current && !locked && choice.providerKey !== nativeProviderKey(current)));
  const resetToCurrent = (): void => {
    if (!current) return;
    setChoice({ providerKey: nativeProviderKey(current), modelId: current.model, inherited: false });
    setPolicy(current.permissionPolicy);
    setReasoning(current.reasoning);
    setSubagentModel(current.subagentModel ?? null);
  };
  useEffect(() => {
    if (!current || allowChange !== false) return;
    setChoice({ providerKey: nativeProviderKey(current), modelId: current.model, inherited: false });
    setPolicy(current.permissionPolicy);
    setReasoning(current.reasoning);
    setSubagentModel(current.subagentModel ?? null);
  }, [allowChange, current]);
  return <div className="space-y-2">
    <div className="flex min-w-0 items-center gap-1">
      <NativeModelPopover selectedConnection={connection} providers={enabledProviders} disabledProviderKinds={disabledKinds} store={store} selectedProvider={provider} selectedModel={model} selectedModelId={modelId} locked={!!locked} lockReason={lockReason}
        continuation={!!current} openTrigger={pickerTriggers?.model}
        settings={{ catalog: available, subagentModel: agentModel, onSubagentModel: (value) => { choose(); setSubagentModel(value); } }}
        onSelect={(nextProvider, nextModel) => {
          if (locked) return;
          const key = nativeProviderKey(nextProvider);
          const changedProvider = key !== (provider ? nativeProviderKey(provider) : null);
          if (changedProvider) { setPolicy(null); setSubagentModel(undefined); }
          else {
            if (policy === null && policyId) setPolicy(policyId);
            if (subagentModel === undefined) setSubagentModel(agentModel);
          }
          if (changedProvider || model?.id !== nextModel.id) setReasoning(null);
          else if (reasoning === undefined) setReasoning(effort);
          setChoice({ providerKey: key, modelId: nextModel.id, inherited: false });
        }} />
      <ComposerSettingPopover name="Permissions" choices={policyChoices} selectedId={policyId}
        placeholder={policyId ? "Permissions unavailable" : "Choose permissions"} disabled={!usable || !policyChoices.length} locked={!!locked} lockReason={lockReason} continuation={!!current} openTrigger={pickerTriggers?.policy}
        onSelect={(value) => { choose(); setPolicy(value); }} />
      {effortChoices.length > 0 && <ComposerSettingPopover name="Reasoning" choices={effortChoices} selectedId={effort ?? PROVIDER_REASONING}
        placeholder={effort ?? "Reasoning"} disabled={!usable} locked={!!locked} lockReason={lockReason} continuation={!!current} openTrigger={pickerTriggers?.effort}
        onSelect={(value) => { choose(); setReasoning(value === PROVIDER_REASONING ? null : value); }} />}
      {/* Usage is read from this computer's accounts, which are not the ones another computer runs on. */}
      {!remoteHost && <ProviderUsageWidget connection={connection} provider={provider} />}
      {hasPendingChange && <Button type="button" size="sm" variant="ghost" className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
        aria-label="Revert provider or model change" tooltip="Revert to current thread settings" onClick={resetToCurrent}>
        <RotateCcw className="size-3" aria-hidden="true" />Reset
      </Button>}
    </div>
    {pendingBinding && current && <p role="status" className="text-xs text-primary/90">{describePendingProviderTransition(current, pendingBinding)}</p>}
    {!state.providers.length ? <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 flex-1 text-xs text-muted-foreground">Install a supported coding agent such as Claude Code, Codex or another ACP agent, sign in, and restart Nora. Your draft stays here.</p>
        {openProviderSettings && <Button type="button" size="sm" variant="outline" className="h-7 shrink-0 text-xs" onClick={openProviderSettings}>Open Providers</Button>}
      </div>
      : !enabledProviders.length && !provider ? <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 flex-1 text-xs text-muted-foreground">No providers are enabled. Enable a provider in Settings → Providers to start a thread.</p>
        {openProviderSettings && <Button type="button" size="sm" variant="outline" className="h-7 shrink-0 text-xs" onClick={openProviderSettings}>Open Providers</Button>}
      </div>
      : resolution.status === "blocked" && resolution.message ? <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="min-w-0 flex-1 text-xs text-muted-foreground">{resolution.message}</p>
        {openProviderSettings && <Button type="button" size="sm" variant="outline" className="h-7 shrink-0 text-xs" onClick={openProviderSettings}>Open Providers</Button>}
      </div> : null}
  </div>;
}
