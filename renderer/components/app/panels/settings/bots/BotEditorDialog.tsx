import { localTimezone } from "@shared/bots/routines/schedule";
import { routineInputsForTemplate } from "@shared/bots/templateRoutines";
import { BotRoutinePresets } from "./BotRoutinePresets";
import { templateConnectorIds, templateConnectorMatches } from "@shared/bots/templateConnectors";
import { useNoraConnectors } from "@/components/app/hooks/useNoraConnectors";
import { BotConnectorFields } from "./BotConnectorFields";
import { BotAccountConnectorFields } from "./BotAccountConnectorFields";
import { useRuntimeAccountConnectors } from "@/components/app/hooks/useRuntimeAccountConnectors";
import { useRemoteHost } from "@/components/app/hooks/useRemoteHost";
import { startingWorkspaces } from "@/components/app/logic/remote-runtimes/ownWorkspaces";
import { useRemoteRuntimes } from "@/components/app/hooks/useRemoteRuntimes";
import { useThreadTime } from "@/components/app/hooks/useThreadTime";
import { serverBotsEnded } from "@/components/app/logic/plan/serverBots";
import { botChangeProblem, newBotProblem } from "@/components/app/logic/remote-runtimes/botChanges";
import { useMemo, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { AlertCircle, Brain, Clock, FileText, Shield, MessageCircle, User, Wrench, X } from "lucide-react";
import { BOT_INSTRUCTIONS_MAX, BOT_NAME_MAX, BOT_ROLE_MAX } from "@shared/bots/contracts";
import { sameBotScope } from "@shared/bots/settingsMutations";
import { sharedBotFileName, SHARED_BOT_DIRECTORY } from "@shared/bots/botFile";
import { DialogDismissProvider } from "@/components/app/context/dialogDismissContext";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { botEditorDraft, botFromEditorDraft, movedBotEditorDraft, newBotEditorDraft, templateEditorDraft } from "@/components/app/logic/botEditor";
import { guardrailsFromDraft } from "@/components/app/logic/botGuardrailsDraft";
import { randomBotAvatarSeed } from "@shared/bots/avatar/resolve";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { ProviderModelFields } from "../ProviderModelFields";
import { BotAvatarEditor } from "./BotAvatarEditor";
import { BotCapabilitiesFields } from "./BotCapabilitiesFields";
import { BotGuardrailsFields } from "./BotGuardrailsFields";
import { BotModelTiersFields } from "./BotModelTiersFields";
import { BotPermissionPolicyField } from "./BotPermissionPolicyField";
import { BotHomeFilesSection } from "./BotHomeFilesSection";
import { BotDeviceField } from "./BotDeviceField";
import { BotScopeFields } from "./BotScopeFields";
import { BotSkillsSection } from "./BotSkillsSection";
import { BotMemorySection } from "./BotMemorySection";
import type { BotEditorDialogProps, BotEditorDraft } from "@/components/app/types/botEditor.types";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";

const DEVICE_FIELD_ID = "bot-device";

type EditorTab = "general" | "access" | "guardrails" | "files" | "skills" | "memory";

/** Mounted per editing session (keyed by the caller), so every opening starts from the saved bot or a fresh draft. */
export function BotEditorDialog({ target, workspace, defaultScope, takenIds, template, device, onClose }: BotEditorDialogProps) {
  const { boot, request } = useNativeRuntimePorts();
  // Connectors, home files, skills and notes are read from this computer, so a bot on another one is edited without them.
  const remote = useRemoteHost();
  const connectors = useNoraConnectors(!remote);
  const existing = target?.bot ?? null;
  const serversEnded = serverBotsEnded(useRemoteRuntimes().plan, useThreadTime());
  const blocked = existing ? botChangeProblem(remote) : newBotProblem(remote, serversEnded);
  const [tab, setTab] = useState<EditorTab>("general");
  const [draft, setDraft] = useState<BotEditorDraft>(() => existing ? botEditorDraft(existing)
    : device?.moved ? movedBotEditorDraft(device.moved, boot)
    : template ? templateEditorDraft(template, defaultScope, boot.personalization.threadModel ?? null, randomBotAvatarSeed())
    : newBotEditorDraft(defaultScope, boot.personalization.threadModel ?? null, randomBotAvatarSeed()));
  const accountConnectors = useRuntimeAccountConnectors(draft.model);
  const [connectorsChanged, setConnectorsChanged] = useState(false);
  const useTemplateConnectors = !remote && !!template && !existing && !connectorsChanged;
  const connectorWorkspaceId = draft.scope.kind === "workspace" ? draft.scope.workspaceId : workspace?.id ?? null;
  const effectiveDraft = useTemplateConnectors ? { ...draft, connectorIds: templateConnectorIds(template, connectors.connectors ?? [],
    connectorWorkspaceId ? { workspaceId: connectorWorkspaceId, botId: null } : undefined) } : draft;
  const matchingConnectors = useTemplateConnectors && connectors.connectors === null && !connectors.loadError;
  const offersRoutines = !remote || remote.offers.routines;
  const routineWorkspaces = remote ? startingWorkspaces(boot.workspaces) : boot.workspaces;
  const [routineIds, setRoutineIds] = useState<string[]>(() => template && !existing && offersRoutines ? [...template.routineTemplateIds] : []);
  const [routineWorkspace, setRoutineWorkspace] = useState(workspace?.id ?? routineWorkspaces[0]?.id ?? "");
  const routineWorkspaceId = draft.scope.kind === "workspace" ? draft.scope.workspaceId : routineWorkspace;
  const missingRoutineWorkspace = !existing && routineIds.length > 0 && !boot.workspaces.some((entry) => entry.id === routineWorkspaceId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const update = (patch: Partial<BotEditorDraft>): void => { if ("connectorIds" in patch) setConnectorsChanged(true); setDraft((current) => ({ ...current, ...patch })); setError(null); };
  const guardrailCheck = useMemo(() => guardrailsFromDraft(draft.guardrails), [draft.guardrails]);
  const guardrailErrors = guardrailCheck.ok ? {} : guardrailCheck.errors;
  const leavesRepository = existing?.scope.kind === "workspace" && existing.scope.storage === "shared" && !sameBotScope(existing.scope, draft.scope);

  const tabs: readonly { id: EditorTab; label: string; Icon: typeof User }[] = existing && !remote
    ? [
      { id: "general", label: "General", Icon: User },
      { id: "files", label: "Home files", Icon: FileText },
      { id: "skills", label: "Skills", Icon: Wrench },
      { id: "access", label: "Tools & access", Icon: Shield },
      { id: "guardrails", label: "Guardrails", Icon: Clock },
      { id: "memory", label: "Notes", Icon: Brain }
    ]
    : [
      { id: "general", label: "General", Icon: User },
      { id: "access", label: "Tools & access", Icon: Shield },
      { id: "guardrails", label: "Guardrails", Icon: Clock }
    ];

  const save = async (): Promise<void> => {
    const result = botFromEditorDraft(effectiveDraft, existing, takenIds);
    if (!result.ok) { setError(result.message); setTab(guardrailCheck.ok ? "general" : "guardrails"); return; }
    setBusy(true);
    try {
      const initialRoutines = template && !existing ? routineInputsForTemplate(template, routineIds, result.bot, routineWorkspaceId, localTimezone()) : undefined;
      await request({ kind: "save-bot", bot: result.bot, previousScope: existing?.scope ?? null,
        ...(initialRoutines?.length ? { initialRoutines } : {}),
        ...(!existing && draft.seedBootstrap ? { seedBootstrap: true } : {}) });
      onClose();
    }
    catch (cause) { setError(readIpcErrorMessage(cause, "The bot could not be saved. Try again.")); }
    finally { setBusy(false); }
  };

  const remove = async (): Promise<void> => {
    if (!existing) return;
    if (!confirmDelete) { setConfirmDelete(true); return; }
    setBusy(true);
    try { await request({ kind: "delete-bot", botId: existing.id, scope: existing.scope }); onClose(); }
    catch (cause) { setError(readIpcErrorMessage(cause, "The bot could not be deleted. Try again.")); }
    finally { setBusy(false); }
  };

  const modelWorkspace = workspace ?? boot.workspaces[0] ?? null;

  return <Dialog.Root open onOpenChange={(next) => { if (!next && !busy) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="glass-modal-overlay fixed inset-0 z-[30000] bg-background/70" />
      <Dialog.Content aria-describedby={undefined}
        onOpenAutoFocus={(event) => {
          // Changing the device reopens the editor, so focus goes back to the field that did it.
          if (!device?.moved) return;
          event.preventDefault();
          document.getElementById(DEVICE_FIELD_ID)?.focus();
        }}
        className="fixed left-1/2 top-1/2 z-[30001] flex h-[min(680px,calc(100dvh-3rem))] w-[min(920px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-lg border bg-card shadow-panel outline-none">
        <DialogDismissProvider onDismiss={onClose}>
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={(event) => { event.preventDefault(); void save(); }}>
          <div className="shrink-0 border-b px-6 pt-5">
            <div className="flex items-center justify-between gap-3">
              <Dialog.Title className="text-lg font-semibold">{existing ? `Edit ${existing.name}` : template ? `New bot from ${template.role}` : "New bot"}</Dialog.Title>
              <Dialog.Close asChild><Button type="button" variant="ghost" size="icon" className="shrink-0" aria-label="Close" disabled={busy}><X className="size-4" aria-hidden="true" /></Button></Dialog.Close>
            </div>

            <div className="mt-4 flex gap-1 overflow-x-auto" role="tablist" aria-label="Bot editor sections">
              {tabs.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition-colors",
                    tab === id
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Icon className="size-3.5" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
            {tab === "general" && (
              <div className="grid items-start gap-x-8 gap-y-4 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
                <div className="space-y-3.5">
                  <BotAvatarEditor avatar={draft.avatar} disabled={busy} onChange={(avatar) => update({ avatar })} />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block space-y-1.5 text-sm"><span className="font-medium">Name</span>
                      <Input value={draft.name} maxLength={BOT_NAME_MAX} disabled={busy} placeholder="Ada" onChange={(event) => update({ name: event.target.value })} autoFocus={!device?.moved} /></label>
                    <label className="block space-y-1.5 text-sm"><span className="font-medium">Role</span>
                      <Input value={draft.role} maxLength={BOT_ROLE_MAX} disabled={busy} placeholder="Release manager" onChange={(event) => update({ role: event.target.value })} /></label>
                  </div>
                  {device && !existing && <BotDeviceField id={DEVICE_FIELD_ID} disabled={busy}
                    onChange={(runtimeId) => device.onChange(runtimeId, { draft, suggestedModel: boot.personalization.threadModel ?? null })} />}
                  <BotScopeFields scope={draft.scope} workspace={workspace} botId={existing?.id ?? null} disabled={busy} onChange={(scope) => update({ scope })} />
                  {leavesRepository && existing && <p role="status" className="text-xs text-amber-700 dark:text-amber-400">
                    Saving removes <code>{SHARED_BOT_DIRECTORY}/{sharedBotFileName(existing.id)}</code> from the workspace. Collaborators who use it will lose this bot.</p>}
                </div>

                <div className="space-y-3.5">
                  <div className="space-y-1.5 text-sm"><span className="font-medium">Model</span>
                    {modelWorkspace ? <ProviderModelFields workspace={modelWorkspace.workspace} value={draft.model} disabled={busy} layout="inline"
                      onChange={(model) => {
                        const providerChanged = !model || !draft.model || model.kind !== draft.model.kind || model.instanceId !== draft.model.instanceId;
                        update(providerChanged ? { model, permissionPolicy: null } : { model });
                      }}
                      labels={{ provider: "Bot provider", model: "Bot model" }} />
                      : <p className="text-sm text-muted-foreground">Add a workspace to choose a model.</p>}</div>
                  {modelWorkspace && <BotModelTiersFields workspace={modelWorkspace.workspace} fallbackModel={draft.fallbackModel} routineModel={draft.routineModel}
                    disabled={busy} onChange={update} />}

                  {!existing && <label className="flex cursor-pointer items-start gap-2.5 rounded-md border p-3 text-xs hover:bg-muted/40">
                    <input type="checkbox" className="mt-0.5" disabled={busy} checked={draft.seedBootstrap}
                      onChange={(event) => update({ seedBootstrap: event.target.checked })} />
                    <span>
                      <span className="flex items-center gap-1.5 font-medium text-foreground">
                        <MessageCircle className="size-3.5 text-primary" aria-hidden="true" />
                        Guided first-chat onboarding (<code>BOOTSTRAP.md</code>)
                      </span>
                      <span className="mt-0.5 block text-muted-foreground">Have this bot introduce itself in its first chat and interview you to co-write its <code>SOUL.md</code> and <code>USER.md</code>.</span>
                    </span>
                  </label>}

                  {(existing || !draft.seedBootstrap) && (
                    <label className="block space-y-1.5 text-sm">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-medium">Soul (<code>SOUL.md</code>)</span>
                        <span className="text-xs text-muted-foreground">{draft.instructions.length.toLocaleString()} / {BOT_INSTRUCTIONS_MAX.toLocaleString()}</span>
                      </div>
                      <Textarea
                        value={draft.instructions}
                        maxLength={BOT_INSTRUCTIONS_MAX}
                        disabled={busy}
                        rows={existing ? 10 : 8}
                        className={cn("resize-y font-mono text-xs leading-relaxed", existing ? "min-h-[210px]" : "min-h-[165px]")}
                        placeholder="Describe who this bot is: its voice, operating principles, how it communicates, and what it must never do."
                        onChange={(event) => update({ instructions: event.target.value })}
                      />
                      <span className="block text-xs text-muted-foreground">Synced with <code>SOUL.md</code> in this bot’s home folder.</span>
                    </label>
                  )}

                  {template && !existing && offersRoutines && <BotRoutinePresets template={template} selectedIds={routineIds} workspaces={routineWorkspaces} workspaceId={routineWorkspaceId}
                    workspaceLocked={draft.scope.kind === "workspace"} timezone={localTimezone()} disabled={busy} onSelect={setRoutineIds} onWorkspace={setRoutineWorkspace} />}
                  {missingRoutineWorkspace && <p role="alert" className="text-xs text-destructive">Choose an available workspace for the routine presets, or deselect them.</p>}
                </div>
              </div>
            )}

            {tab === "access" && (
              <div className="max-w-2xl space-y-6">
                <BotCapabilitiesFields capabilities={draft.capabilities} disabled={busy} onChange={(capabilities) => update({ capabilities })} />
                {modelWorkspace && (
                  <div className="border-t pt-5">
                    <BotPermissionPolicyField
                      target="bot"
                      workspace={modelWorkspace.workspace}
                      model={draft.model}
                      access={draft.capabilities.defaultAccess}
                      value={draft.permissionPolicy}
                      disabled={busy}
                      onChange={(permissionPolicy) => update({ permissionPolicy })}
                    />
                  </div>
                )}
                {remote ? <p className="border-t pt-5 text-xs text-muted-foreground">Connectors for bots on {remote.name} can't be chosen from here yet.</p> : <div className="border-t pt-5 space-y-5">
                  <BotConnectorFields connectorIds={effectiveDraft.connectorIds} connectors={connectors.connectors} error={connectors.loadError} disabled={busy || matchingConnectors}
                    recommendations={template ? templateConnectorMatches(template, []).map((match) => match.entry) : []}
                    workspaceId={connectorWorkspaceId} botId={existing?.id ?? null}
                    onChange={(connectorIds) => update({ connectorIds })} />
                  <BotAccountConnectorFields selected={draft.accountConnectors} state={accountConnectors} disabled={busy}
                    onChange={(names) => update({ accountConnectors: names })} />
                  {matchingConnectors && <p role="status" className="text-xs text-muted-foreground">Matching template connectors…</p>}
                  {useTemplateConnectors && connectors.loadError && <p role="alert" className="text-xs text-destructive">Template connectors could not be matched. You can choose them later.</p>}
                </div>}
              </div>
            )}

            {tab === "guardrails" && (
              <div className="max-w-2xl">
                <BotGuardrailsFields guardrails={draft.guardrails} errors={guardrailErrors} disabled={busy} onChange={(guardrails) => update({ guardrails })} />
              </div>
            )}

            {tab === "files" && existing && (
              <BotHomeFilesSection
                botId={existing.id}
                workspaceId={connectorWorkspaceId}
                disabled={busy}
                layout="split"
                onSoulSaved={(content) => setDraft((current) => ({ ...current, instructions: content }))}
              />
            )}

            {tab === "skills" && existing && (
              <div className="max-w-3xl">
                <BotSkillsSection botId={existing.id} workspaceId={connectorWorkspaceId} disabled={busy} />
              </div>
            )}

            {tab === "memory" && existing && (
              <div className="max-w-3xl space-y-2">
                <p className="text-xs text-muted-foreground">
                  Quick notes saved by <code>remember</code> and background reviews. For curated long-term documents and daily logs, see <code>MEMORY.md</code> and <strong>Daily logs</strong> under <strong>Home files</strong>.
                </p>
                <BotMemorySection botId={existing.id} botName={existing.name} scope={{ kind: "all", workspaces: boot.workspaces, currentWorkspace: workspace }} disabled={busy} />
              </div>
            )}

          </div>

          <div className="flex shrink-0 items-center gap-3 border-t bg-muted/45 px-6 py-4">
            {existing && <Button type="button" variant="ghost" className={confirmDelete ? "text-destructive hover:text-destructive" : undefined} disabled={busy || !!blocked} onClick={() => void remove()}>
              {confirmDelete ? `Delete ${existing.name}` : "Delete bot"}</Button>}
            <div className="min-w-0 flex-1">
              {(error ?? blocked) && (
                <p role="alert" className="flex items-center gap-1.5 text-xs text-destructive">
                  <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="min-w-0">{error ?? blocked}</span>
                </p>
              )}
            </div>
            <Dialog.Close asChild><Button type="button" variant="ghost" disabled={busy}>Cancel</Button></Dialog.Close>
            <Button type="submit" disabled={busy || !!blocked || matchingConnectors || missingRoutineWorkspace}>{busy ? "Saving…" : existing ? "Save bot" : "Create bot"}</Button>
          </div>
        </form>
        </DialogDismissProvider>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
