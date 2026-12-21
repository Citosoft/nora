import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, ChevronRight, CircleAlert, Plus, ShieldAlert } from "lucide-react";
import { noraLoopClient } from "@/components/app/clients/noraLoopClient";
import { ConnectorGalleryDialog } from "@/components/app/dialogs/ConnectorGalleryDialog";
import { useAppImport } from "@/components/app/hooks/useAppImport";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { useNewAppDraft } from "@/components/app/hooks/useNewAppDraft";
import { useNoraConnectors } from "@/components/app/hooks/useNoraConnectors";
import { useOrganizationPorts } from "@/components/app/hooks/useOrganizationPorts";
import { useThreadCenterPorts } from "@/components/app/hooks/useThreadCenterPorts";
import { buildConnectorAccessChoices } from "@/components/app/logic/connectorAccess";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { ImportAppDialog } from "@/components/app/panels/apps/ImportAppDialog";
import { ProviderModelFields } from "@/components/app/panels/settings/ProviderModelFields";
import { BotAvatar } from "@/components/app/shared/BotAvatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DialogBody, DialogFooter } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import type { OrgInstallDialogProps } from "@/components/app/types/organizations.types";
import { isAgentToolAvailable } from "@shared/agentToolState";
import { knownBotIds } from "@shared/bots/catalog";
import { CONNECTOR_GALLERY, galleryEntryForUrl } from "@shared/connectors/gallery";
import {
  buildInstalledBotDefinition,
  buildInstalledWorkflowPayload,
  matchLibraryConnectorIds,
  parsePortableApp,
  parsePortableBot,
  parsePortableWorkflow
} from "@shared/org-server/libraryCodecs";
import type { AppFile, PickedAppFile } from "@shared/types/apps/portable.types";
import type { BotScope } from "@shared/types/bots/bots.types";
import type { LibraryVersionBody } from "@shared/types/org-server/library.types";
import type { PortableBotDefinition, PortableWorkflowDefinition } from "@shared/types/org-server/libraryCodecs.types";
import type { ThreadModelDefault } from "@shared/types/personalization/threadModel.types";
import { OrgModalFrame } from "./OrgModalFrame";

export function OrgInstallDialog({ selected, item, onClose, onInstalled }: OrgInstallDialogProps) {
  const { run } = useOrganizationPorts();
  const [body, setBody] = useState<LibraryVersionBody | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setBody(null);
    setError(null);
    void run(selected.server, {
      kind: "library-version",
      orgId: selected.org.id,
      itemId: item.id,
      version: item.latestVersion
    }).then((outcome) => {
      if (!active) return;
      if (!outcome.ok) {
        setError(outcome.message);
        return;
      }
      setBody(outcome.value);
    });
    return () => { active = false; };
  }, [run, selected.server, selected.org.id, item.id, item.latestVersion]);

  const recordInstall = async (): Promise<void> => {
    await run(selected.server, {
      kind: "record-install",
      orgId: selected.org.id,
      itemId: item.id,
      input: { version: item.latestVersion }
    });
    await onInstalled();
  };

  if (!body) {
    return (
      <OrgModalFrame open title={error ? "Could not load item" : `Install ${item.name}`} onClose={onClose}>
        <DialogBody className="px-5 py-4">
          {error ? (
            <p role="alert" className="text-sm text-destructive">{error}</p>
          ) : (
            <div role="status" aria-label="Loading definition" className="space-y-2.5">
              <div className="h-3.5 w-3/4 animate-pulse rounded bg-muted" />
              <div className="h-3.5 w-1/2 animate-pulse rounded bg-muted" />
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>{error ? "Close" : "Cancel"}</Button>
        </DialogFooter>
      </OrgModalFrame>
    );
  }

  if (item.kind === "bot") {
    const portable = parsePortableBot(body.definition);
    if (!portable) return <InvalidDefinitionDialog title={item.name} onClose={onClose} />;
    return (
      <OrgBotInstallDialog
        orgName={selected.org.name}
        version={body.version.version}
        portable={portable}
        requirements={body.item.requirements}
        onRecordInstall={recordInstall}
        onClose={onClose}
      />
    );
  }

  if (item.kind === "workflow") {
    const portable = parsePortableWorkflow(body.definition);
    if (!portable) return <InvalidDefinitionDialog title={item.name} onClose={onClose} />;
    return (
      <OrgWorkflowInstallDialog
        orgName={selected.org.name}
        version={body.version.version}
        portable={portable}
        onRecordInstall={recordInstall}
        onClose={onClose}
      />
    );
  }

  const appFile = parsePortableApp(body.definition);
  if (!appFile) return <InvalidDefinitionDialog title={item.name} onClose={onClose} />;
  return (
    <OrgAppInstallReview
      orgName={selected.org.name}
      appFile={appFile}
      onRecordInstall={recordInstall}
      onClose={onClose}
    />
  );
}

function InvalidDefinitionDialog({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <OrgModalFrame open title={`Could not install ${title}`} onClose={onClose}>
      <DialogBody className="px-5 py-4">
        <p role="alert" className="text-sm text-destructive">
          This library item's definition is not in a format this version of Nora understands.
        </p>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>Close</Button>
      </DialogFooter>
    </OrgModalFrame>
  );
}

function OrgBotInstallDialog({
  orgName,
  version,
  portable,
  requirements,
  onRecordInstall,
  onClose
}: {
  orgName: string;
  version: number;
  portable: PortableBotDefinition;
  requirements: LibraryVersionBody["item"]["requirements"];
  onRecordInstall: () => Promise<void>;
  onClose: () => void;
}) {
  const { boot, request } = useNativeRuntimePorts();
  const { state } = useThreadCenterPorts();
  const connectors = useNoraConnectors();

  const defaultWorkspace = boot.workspaces.find((entry) => entry.id === state.layout.focusedWorkspaceId) ?? boot.workspaces[0] ?? null;
  const [scopeKind, setScopeKind] = useState<"global" | "workspace">("global");
  const [workspaceId, setWorkspaceId] = useState<string>(defaultWorkspace?.id ?? "");
  const [model, setModel] = useState<ThreadModelDefault | null>(() => {
    const fallback = boot.personalization.threadModel ?? null;
    if (portable.preferredProvider) {
      const matchingProvider = boot.providers.find((entry) => entry.kind === portable.preferredProvider?.kind);
      if (matchingProvider && portable.preferredProvider.model) {
        return {
          kind: matchingProvider.kind,
          instanceId: matchingProvider.instanceId,
          model: portable.preferredProvider.model
        };
      }
    }
    return fallback;
  });
  const [addingConnector, setAddingConnector] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasElevatedCapabilities = Boolean(
    portable.capabilities?.defaultAccess === "write" ||
    portable.capabilities?.canManageRoutines ||
    (portable.capabilities?.allowedTools?.length ?? 0) > 0
  );

  const scope: BotScope = scopeKind === "workspace" && workspaceId
    ? { kind: "workspace", workspaceId, storage: "private" }
    : { kind: "global" };
  const modelWorkspace = boot.workspaces.find((entry) => entry.id === workspaceId) ?? defaultWorkspace;
  const takenIds = useMemo(
    () => knownBotIds(boot.personalization.bots, scope.kind === "workspace" ? scope.workspaceId : null, boot.sharedBots),
    [boot.personalization.bots, boot.sharedBots, scope]
  );
  const matchedConnectorIds = useMemo(
    () => matchLibraryConnectorIds(
      requirements.connectors,
      connectors.connectors ?? [],
      scope.kind === "workspace" ? { workspaceId: scope.workspaceId, botId: null } : undefined
    ),
    [requirements.connectors, connectors.connectors, scope]
  );
  const missingGalleryEntries = useMemo(
    () => requirements.connectors.filter((id) => !(connectors.connectors ?? []).some((c) => c.enabled && galleryEntryForUrl(c.url)?.id === id)),
    [requirements.connectors, connectors.connectors]
  );
  const accessChoices = useMemo(() => buildConnectorAccessChoices(boot), [boot]);

  const install = async (): Promise<void> => {
    if (!model) {
      setError("Choose a provider and model for this bot.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const bot = buildInstalledBotDefinition({
        portable,
        requirements,
        binding: {
          kind: model.kind,
          instanceId: model.instanceId,
          model: model.model,
          reasoning: portable.preferredProvider?.kind === model.kind ? (portable.preferredProvider.reasoning ?? null) : null,
          permissionPolicy: null
        },
        scope,
        takenIds,
        connectors: connectors.connectors ?? [],
        connectorIds: matchedConnectorIds
      });
      await request({ kind: "save-bot", bot, previousScope: null });
      await onRecordInstall();
      onClose();
    } catch (cause) {
      setError(readIpcErrorMessage(cause, "Could not install this bot."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <OrgModalFrame
        open={!addingConnector}
        busy={busy}
        widthClassName="w-[min(36rem,calc(100vw-2rem))]"
        title={`Install ${portable.name}`}
        description={`Bot v${version} from ${orgName}. Runs on your computer with your model and connectors.`}
        onClose={onClose}
      >
        <DialogBody className="space-y-4 px-5 py-4">
          <div className="flex items-start gap-3 rounded-lg border border-border/70 bg-background/50 p-3.5">
            <BotAvatar avatar={portable.avatar} size={36} label={portable.name} />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-foreground">{portable.name}</div>
              {portable.role ? <div className="text-xs text-muted-foreground">{portable.role}</div> : null}
              {portable.instructions ? (
                <div className="mt-2 space-y-1.5">
                  <button
                    type="button"
                    aria-expanded={showInstructions}
                    onClick={() => setShowInstructions((open) => !open)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition hover:text-foreground"
                  >
                    {showInstructions ? <ChevronDown className="size-3.5" aria-hidden="true" /> : <ChevronRight className="size-3.5" aria-hidden="true" />}
                    {showInstructions ? "Hide instructions" : "Review full instructions"}
                  </button>
                  {showInstructions ? (
                    <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap break-words rounded-md border border-border/70 bg-muted/30 p-2.5 font-sans text-xs leading-5 text-foreground">
                      {portable.instructions}
                    </pre>
                  ) : (
                    <p className="line-clamp-2 whitespace-pre-wrap text-xs leading-5 text-muted-foreground">
                      {portable.instructions}
                    </p>
                  )}
                </div>
              ) : null}
            </div>
          </div>

          {hasElevatedCapabilities ? (
            <div className="space-y-2 rounded-lg border border-amber-500/30 bg-amber-500/[0.04] p-3">
              <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                <ShieldAlert className="size-3.5 shrink-0 text-amber-500" aria-hidden="true" />
                <span>Requested permissions</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {portable.capabilities?.defaultAccess === "write" ? (
                  <Badge variant="outline" className="border-amber-500/40 text-xs">Workspace write access</Badge>
                ) : null}
                {portable.capabilities?.canManageRoutines ? (
                  <Badge variant="outline" className="border-amber-500/40 text-xs">Manage scheduled routines</Badge>
                ) : null}
                {(portable.capabilities?.allowedTools?.length ?? 0) > 0 ? (
                  <Badge variant="outline" className="text-xs">
                    {portable.capabilities?.allowedTools?.length} explicit tool rules
                  </Badge>
                ) : null}
              </div>
              <p className="text-xs text-muted-foreground">
                Review the instructions above before installing. You can adjust permissions anytime in Bot settings.
              </p>
            </div>
          ) : null}

          {requirements.connectors.length > 0 ? (
            <div className="space-y-2 rounded-lg border border-border/70 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-foreground">Connectors</span>
                {missingGalleryEntries.length > 0 ? (
                  <Button type="button" variant="outline" size="sm" className="h-7 gap-1 text-xs" onClick={() => setAddingConnector(true)}>
                    <Plus className="size-3" aria-hidden="true" />
                    Add connector
                  </Button>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {requirements.connectors.map((id) => {
                  const label = CONNECTOR_GALLERY.find((entry) => entry.id === id)?.name ?? id;
                  const connected = !missingGalleryEntries.includes(id);
                  return (
                    <Badge key={id} variant="outline" className={connected ? "gap-1 border-emerald-500/40 text-emerald-700 dark:text-emerald-400" : "gap-1"}>
                      {connected ? <Check className="size-3" aria-hidden="true" /> : <CircleAlert className="size-3 text-amber-500" aria-hidden="true" />}
                      {label}
                    </Badge>
                  );
                })}
              </div>
              {missingGalleryEntries.length > 0 ? (
                <p className="text-xs text-muted-foreground">
                  You can install the bot now and connect missing tools later in Bot settings.
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Availability</span>
              <Select
                aria-label="Bot availability"
                value={scopeKind}
                disabled={busy}
                onChange={(event) => setScopeKind(event.target.value as "global" | "workspace")}
              >
                <option value="global">All workspaces</option>
                {boot.workspaces.length > 0 ? <option value="workspace">One workspace</option> : null}
              </Select>
            </label>
            {scopeKind === "workspace" ? (
              <label className="block space-y-1.5 text-sm">
                <span className="font-medium">Workspace</span>
                <Select
                  aria-label="Target workspace"
                  value={workspaceId}
                  disabled={busy}
                  onChange={(event) => setWorkspaceId(event.target.value)}
                >
                  {boot.workspaces.map((ws) => <option key={ws.id} value={ws.id}>{ws.name}</option>)}
                </Select>
              </label>
            ) : null}
          </div>

          <div className="space-y-1.5 text-sm">
            <span className="font-medium">Model</span>
            {modelWorkspace ? (
              <ProviderModelFields
                workspace={modelWorkspace.workspace}
                value={model}
                disabled={busy}
                layout="inline"
                onChange={setModel}
                labels={{ provider: "Bot provider", model: "Bot model" }}
              />
            ) : (
              <p className="text-xs text-muted-foreground">Add a workspace first to choose a model.</p>
            )}
          </div>

          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={busy || !model} onClick={() => void install()}>
            {busy ? "Installing…" : "Install bot"}
          </Button>
        </DialogFooter>
      </OrgModalFrame>
      <ConnectorGalleryDialog
        open={addingConnector}
        onOpenChange={setAddingConnector}
        onCreate={connectors.create}
        accessChoices={accessChoices}
        addedUrls={(connectors.connectors ?? []).map((entry) => entry.url)}
      />
    </>
  );
}

function OrgWorkflowInstallDialog({
  orgName,
  version,
  portable,
  onRecordInstall,
  onClose
}: {
  orgName: string;
  version: number;
  portable: PortableWorkflowDefinition;
  onRecordInstall: () => Promise<void>;
  onClose: () => void;
}) {
  const { boot } = useNativeRuntimePorts();
  const { state } = useThreadCenterPorts();
  const snapshot = useCanonicalAppSnapshot();

  const [workspaceId, setWorkspaceId] = useState<string>(
    state.layout.focusedWorkspaceId ?? boot.workspaces[0]?.id ?? ""
  );
  const [expandedStages, setExpandedStages] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const availableToolIds = useMemo(() => {
    const catalog = snapshot?.agentCatalog ?? [];
    const fromCatalog = catalog
      .filter((tool) => isAgentToolAvailable(tool) && boot.providers.some((provider) => provider.kind === tool.id))
      .map((tool) => tool.id);
    if (fromCatalog.length > 0) return fromCatalog;
    return [...new Set(boot.providers.map((provider) => provider.kind))];
  }, [snapshot?.agentCatalog, boot.providers]);

  const fallbackToolId = availableToolIds[0] ?? portable.stages[0]?.toolId ?? "claude";

  const install = async (): Promise<void> => {
    if (!workspaceId) {
      setError("Choose a workspace to install this workflow into.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const payload = buildInstalledWorkflowPayload({
        portable,
        projectId: workspaceId,
        availableToolIds,
        fallbackToolId,
        id: `loop-${crypto.randomUUID()}`
      });
      await noraLoopClient.saveLoopDefinition(payload);
      await onRecordInstall();
      onClose();
    } catch (cause) {
      setError(readIpcErrorMessage(cause, "Could not install this workflow."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <OrgModalFrame
      open
      busy={busy}
      widthClassName="w-[min(36rem,calc(100vw-2rem))]"
      title={`Install ${portable.name}`}
      description={`Workflow v${version} from ${orgName}.`}
      onClose={onClose}
    >
      <DialogBody className="space-y-4 px-5 py-4">
        {portable.description ? <p className="text-sm text-muted-foreground">{portable.description}</p> : null}

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-foreground">
            <span>
              Stages ({portable.stages.length}) · up to {portable.limits.maxIterations} {portable.limits.maxIterations === 1 ? "iteration" : "iterations"}
            </span>
            <button
              type="button"
              aria-expanded={expandedStages}
              onClick={() => setExpandedStages((open) => !open)}
              className="inline-flex items-center gap-1 font-medium text-muted-foreground transition hover:text-foreground"
            >
              {expandedStages ? <ChevronDown className="size-3.5" aria-hidden="true" /> : <ChevronRight className="size-3.5" aria-hidden="true" />}
              {expandedStages ? "Collapse instructions" : "Review full instructions"}
            </button>
          </div>
          <ol className="divide-y divide-border/60 rounded-lg border border-border/70 bg-background/50">
            {portable.stages.map((stage, index) => (
              <li key={stage.id} className="px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2 font-medium text-foreground">
                  <span className="text-muted-foreground">{index + 1}.</span>
                  <span>{stage.name}</span>
                  <Badge variant="outline" className="text-[10px] font-normal">{stage.kind}</Badge>
                </div>
                {expandedStages ? (
                  <pre className="mt-1.5 max-h-40 overflow-y-auto whitespace-pre-wrap break-words rounded border border-border/60 bg-muted/30 p-2 font-sans text-xs leading-5 text-foreground">
                    {stage.instructions}
                  </pre>
                ) : (
                  <p className="mt-1 line-clamp-2 text-muted-foreground">{stage.instructions}</p>
                )}
              </li>
            ))}
          </ol>
        </div>

        <label className="block space-y-1.5 text-sm">
          <span className="font-medium">Install into workspace</span>
          {boot.workspaces.length === 0 ? (
            <p className="text-xs text-muted-foreground">Add a workspace first to install workflows.</p>
          ) : (
            <Select
              aria-label="Target workspace"
              value={workspaceId}
              disabled={busy}
              onChange={(event) => setWorkspaceId(event.target.value)}
            >
              {boot.workspaces.map((ws) => <option key={ws.id} value={ws.id}>{ws.name}</option>)}
            </Select>
          )}
        </label>

        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button>
        <Button type="button" disabled={busy || !workspaceId} onClick={() => void install()}>
          {busy ? "Installing…" : "Install workflow"}
        </Button>
      </DialogFooter>
    </OrgModalFrame>
  );
}

function OrgAppInstallReview({
  orgName,
  appFile,
  onRecordInstall,
  onClose
}: {
  orgName: string;
  appFile: AppFile;
  onRecordInstall: () => Promise<void>;
  onClose: () => void;
}) {
  const draft = useNewAppDraft();
  const initialFile = useMemo<PickedAppFile>(() => ({ path: orgName, file: appFile }), [orgName, appFile]);
  const importer = useAppImport(
    draft,
    () => {
      void onRecordInstall().finally(onClose);
    },
    initialFile
  );
  return <ImportAppDialog draft={draft} importer={{ ...importer, cancel: onClose }} />;
}
