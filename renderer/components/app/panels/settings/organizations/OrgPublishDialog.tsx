import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Bot, LayoutGrid, Repeat2, ShieldCheck } from "lucide-react";
import { appsClient } from "@/components/app/clients/appsClient";
import { noraLoopClient } from "@/components/app/clients/noraLoopClient";
import { useApps } from "@/components/app/hooks/useApps";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { useNoraConnectors } from "@/components/app/hooks/useNoraConnectors";
import { useOrganizationPorts } from "@/components/app/hooks/useOrganizationPorts";
import { useThreadCenterPorts } from "@/components/app/hooks/useThreadCenterPorts";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { BotAvatar } from "@/components/app/shared/BotAvatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DialogBody, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { OrgPublishDialogProps } from "@/components/app/types/organizations.types";
import { effectiveBots, workspaceBotSettings } from "@shared/bots/catalog";
import { CONNECTOR_GALLERY } from "@shared/connectors/gallery";
import { ORG_LIMITS } from "@shared/org-server/constants";
import { detectPotentialSecrets, encodePortableApp, encodePortableBot, encodePortableWorkflow } from "@shared/org-server/libraryCodecs";
import type { BotDefinition } from "@shared/types/bots/bots.types";
import type { LoopDefinition } from "@shared/types/loop.types";
import type { LibraryKind } from "@shared/types/org-server/library.types";
import { OrgModalFrame } from "./OrgModalFrame";

const KIND_TABS: readonly { kind: LibraryKind; label: string; Icon: typeof Bot }[] = [
  { kind: "bot", label: "Bot", Icon: Bot },
  { kind: "workflow", label: "Workflow", Icon: Repeat2 },
  { kind: "app", label: "App", Icon: LayoutGrid }
];

export function OrgPublishDialog({ open, selected, existingItems, onClose, onPublished }: OrgPublishDialogProps) {
  const { run } = useOrganizationPorts();
  const { boot } = useNativeRuntimePorts();
  const { state } = useThreadCenterPorts();
  const { connectors } = useNoraConnectors();
  const { apps } = useApps();

  const [kind, setKind] = useState<LibraryKind>("bot");
  const [targetItemId, setTargetItemId] = useState<string>("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const [selectedBotKey, setSelectedBotKey] = useState<string>("");
  const [workflowWorkspaceId, setWorkflowWorkspaceId] = useState<string>(
    state.layout.focusedWorkspaceId ?? boot.workspaces[0]?.id ?? ""
  );
  const [workflows, setWorkflows] = useState<readonly LoopDefinition[]>([]);
  const [loadingWorkflows, setLoadingWorkflows] = useState(false);
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string>("");
  const [selectedAppId, setSelectedAppId] = useState<string>("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Collect all unique local bots (global + per-workspace private & shared).
  const allBots = useMemo(() => {
    const entries: { key: string; bot: BotDefinition; scopeLabel: string }[] = [];
    for (const entry of effectiveBots(boot.personalization.bots, null, [])) {
      entries.push({ key: `global:${entry.bot.id}`, bot: entry.bot, scopeLabel: "Global" });
    }
    for (const workspace of boot.workspaces) {
      const shared = boot.sharedBots.find((item) => item.workspaceId === workspace.id)?.bots ?? [];
      for (const bot of shared) {
        entries.push({ key: `shared:${workspace.id}:${bot.id}`, bot, scopeLabel: `${workspace.name} (shared)` });
      }
      for (const bot of workspaceBotSettings(boot.personalization.bots, workspace.id).private) {
        entries.push({ key: `private:${workspace.id}:${bot.id}`, bot, scopeLabel: workspace.name });
      }
    }
    return entries;
  }, [boot.personalization.bots, boot.sharedBots, boot.workspaces]);

  useEffect(() => {
    if (kind !== "workflow" || !workflowWorkspaceId) {
      setWorkflows([]);
      return;
    }
    let active = true;
    setLoadingWorkflows(true);
    void noraLoopClient.listLoopDefinitions(workflowWorkspaceId).then(
      (list) => {
        if (!active) return;
        setWorkflows(list);
        setSelectedWorkflowId((current) => list.some((entry) => entry.id === current) ? current : (list[0]?.id ?? ""));
      },
      (cause: unknown) => {
        if (active) setError(readIpcErrorMessage(cause, "Could not load workflows."));
      }
    ).finally(() => { if (active) setLoadingWorkflows(false); });
    return () => { active = false; };
  }, [kind, workflowWorkspaceId]);

  const activeBot = useMemo(
    () => allBots.find((entry) => entry.key === selectedBotKey) ?? allBots[0] ?? null,
    [allBots, selectedBotKey]
  );
  const activeWorkflow = useMemo(
    () => workflows.find((entry) => entry.id === selectedWorkflowId) ?? workflows[0] ?? null,
    [workflows, selectedWorkflowId]
  );
  const activeAppSummary = useMemo(
    () => (apps ?? []).find((entry) => entry.id === selectedAppId) ?? apps?.[0] ?? null,
    [apps, selectedAppId]
  );

  const sameKindExisting = useMemo(
    () => existingItems.filter((entry) => entry.kind === kind),
    [existingItems, kind]
  );

  // Sync default name/description when selection changes.
  useEffect(() => {
    setTargetItemId("");
    setError(null);
    if (kind === "bot" && activeBot) {
      setName(activeBot.bot.name);
      setDescription(activeBot.bot.role);
    } else if (kind === "workflow" && activeWorkflow) {
      setName(activeWorkflow.name);
      setDescription(activeWorkflow.description);
    } else if (kind === "app" && activeAppSummary) {
      setName(activeAppSummary.name);
      setDescription("");
    } else {
      setName("");
      setDescription("");
    }
  }, [kind, activeBot?.key, activeWorkflow?.id, activeAppSummary?.id]);

  const previewConnectorIds = useMemo(() => {
    if (kind === "bot" && activeBot) {
      return encodePortableBot(activeBot.bot, connectors ?? []).requirements.connectors;
    }
    return [];
  }, [kind, activeBot, connectors]);

  const canSubmit = Boolean(
    name.trim() && (
      (kind === "bot" && activeBot) ||
      (kind === "workflow" && activeWorkflow) ||
      (kind === "app" && activeAppSummary)
    )
  );

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!canSubmit || busy) return;
    setBusy(true);
    setError(null);
    try {
      let encoded;
      if (kind === "bot" && activeBot) {
        encoded = encodePortableBot(activeBot.bot, connectors ?? []);
      } else if (kind === "workflow" && activeWorkflow) {
        encoded = encodePortableWorkflow(activeWorkflow);
      } else if (kind === "app" && activeAppSummary) {
        const reply = await appsClient.request({ kind: "get", id: activeAppSummary.id });
        if (reply.kind !== "app") throw new Error("Could not load the app definition.");
        encoded = encodePortableApp(reply.app, connectors ?? [], new Date().toISOString());
      } else {
        throw new Error("Choose an item to publish.");
      }

      const secretFindings = detectPotentialSecrets(encoded.definition);
      if (secretFindings.length > 0) {
        const first = secretFindings[0];
        setError(
          `Publishing blocked: detected a possible ${first.kind} in ${first.field}. Remove credentials or tokens before sharing with your organisation.`
        );
        return;
      }

      const outcome = await run(selected.server, {
        kind: "publish",
        orgId: selected.org.id,
        input: {
          ...(targetItemId ? { itemId: targetItemId } : {}),
          kind: encoded.kind,
          name: name.trim(),
          description: description.trim(),
          requirements: encoded.requirements,
          definition: encoded.definition
        }
      });
      if (!outcome.ok) {
        setError(outcome.message);
        return;
      }
      await onPublished();
      onClose();
    } catch (cause) {
      setError(readIpcErrorMessage(cause, "Could not publish to the library."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <OrgModalFrame
      open={open}
      busy={busy}
      widthClassName="w-[min(36rem,calc(100vw-2rem))]"
      title={`Publish to ${selected.org.name}`}
      description="Share a bot, workflow or app with your organisation. Credentials, tokens and local paths are never included."
      onClose={onClose}
    >
      <form onSubmit={(event) => void submit(event)} className="flex min-h-0 flex-1 flex-col">
        <DialogBody className="space-y-4 px-5 py-4">
          <div className="grid grid-cols-3 gap-2" role="tablist" aria-label="Item kind">
            {KIND_TABS.map(({ kind: tabKind, label, Icon }) => (
              <button
                key={tabKind}
                type="button"
                role="tab"
                aria-selected={kind === tabKind}
                disabled={busy}
                onClick={() => setKind(tabKind)}
                className={[
                  "flex items-center justify-center gap-2 rounded-md border px-3 py-2 text-xs font-medium transition",
                  kind === tabKind
                    ? "border-primary bg-primary/10 text-foreground"
                    : "border-border/70 bg-background text-muted-foreground hover:text-foreground"
                ].join(" ")}
              >
                <Icon className="size-3.5" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>

          {kind === "bot" ? (
            <div className="space-y-1.5 text-sm">
              <span className="font-medium">Choose a bot</span>
              {allBots.length === 0 ? (
                <p className="rounded-md border border-border/70 px-3 py-2.5 text-xs text-muted-foreground">
                  You don't have any local bots to publish yet.
                </p>
              ) : (
                <ul role="listbox" aria-label="Local bots" className="max-h-44 divide-y divide-border/60 overflow-y-auto rounded-md border border-border/70 bg-background/50">
                  {allBots.map((entry) => {
                    const isSelected = activeBot?.key === entry.key;
                    return (
                      <li key={entry.key}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          disabled={busy}
                          onClick={() => setSelectedBotKey(entry.key)}
                          className={[
                            "flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm transition",
                            isSelected ? "bg-accent text-foreground" : "hover:bg-accent/50"
                          ].join(" ")}
                        >
                          <BotAvatar avatar={entry.bot.avatar} size={22} />
                          <span className="min-w-0 flex-1 truncate font-medium">{entry.bot.name}</span>
                          {entry.bot.role ? <span className="hidden max-w-[140px] truncate text-xs text-muted-foreground sm:inline">{entry.bot.role}</span> : null}
                          <Badge variant="outline" className="shrink-0 text-[10px] font-normal">{entry.scopeLabel}</Badge>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ) : null}

          {kind === "workflow" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1.5 text-sm">
                <span className="font-medium">Workspace</span>
                <Select
                  aria-label="Workflow workspace"
                  value={workflowWorkspaceId}
                  disabled={busy || boot.workspaces.length === 0}
                  onChange={(event) => setWorkflowWorkspaceId(event.target.value)}
                >
                  {boot.workspaces.map((ws) => (
                    <option key={ws.id} value={ws.id}>{ws.name}</option>
                  ))}
                </Select>
              </label>
              <label className="block space-y-1.5 text-sm">
                <span className="font-medium">Workflow</span>
                {loadingWorkflows ? (
                  <p className="py-2 text-xs text-muted-foreground">Loading workflows…</p>
                ) : workflows.length === 0 ? (
                  <p className="py-2 text-xs text-muted-foreground">No saved workflows in this workspace.</p>
                ) : (
                  <Select
                    aria-label="Workflow to publish"
                    value={activeWorkflow?.id ?? ""}
                    disabled={busy}
                    onChange={(event) => setSelectedWorkflowId(event.target.value)}
                  >
                    {workflows.map((wf) => (
                      <option key={wf.id} value={wf.id}>{wf.name}</option>
                    ))}
                  </Select>
                )}
              </label>
            </div>
          ) : null}

          {kind === "app" ? (
            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Choose an app</span>
              {!apps || apps.length === 0 ? (
                <p className="rounded-md border border-border/70 px-3 py-2.5 text-xs text-muted-foreground">
                  You don't have any local apps to publish yet.
                </p>
              ) : (
                <Select
                  aria-label="App to publish"
                  value={activeAppSummary?.id ?? ""}
                  disabled={busy}
                  onChange={(event) => setSelectedAppId(event.target.value)}
                >
                  {apps.map((app) => (
                    <option key={app.id} value={app.id}>{app.name} (v{app.version})</option>
                  ))}
                </Select>
              )}
            </label>
          ) : null}

          {sameKindExisting.length > 0 ? (
            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Publish as</span>
              <Select
                aria-label="Publish target"
                value={targetItemId}
                disabled={busy}
                onChange={(event) => {
                  const nextId = event.target.value;
                  setTargetItemId(nextId);
                  const existing = sameKindExisting.find((entry) => entry.id === nextId);
                  if (existing) {
                    setName(existing.name);
                    setDescription(existing.description);
                  }
                }}
              >
                <option value="">New library item</option>
                {sameKindExisting.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    New version of "{entry.name}" (v{entry.latestVersion + 1})
                  </option>
                ))}
              </Select>
            </label>
          ) : null}

          <div className="space-y-3">
            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Library name</span>
              <Input
                value={name}
                maxLength={ORG_LIMITS.libraryNameMaxLength}
                disabled={busy}
                placeholder="Name teammates will see"
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Description</span>
              <Textarea
                value={description}
                maxLength={ORG_LIMITS.libraryDescriptionMaxLength}
                rows={2}
                disabled={busy}
                placeholder="What this helps your team do"
                onChange={(event) => setDescription(event.target.value)}
              />
            </label>
          </div>

          {previewConnectorIds.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <span>Required connectors:</span>
              {previewConnectorIds.map((id) => (
                <Badge key={id} variant="outline" className="text-[11px]">
                  {CONNECTOR_GALLERY.find((entry) => entry.id === id)?.name ?? id}
                </Badge>
              ))}
            </div>
          ) : null}

          <div className="flex items-start gap-2 rounded-md border border-border/60 bg-muted/30 px-3 py-2.5 text-xs text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span>Only the portable definition is uploaded. Your credentials, API keys, local paths and account connections stay on this computer.</span>
          </div>

          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={busy || !canSubmit}>
            {busy ? "Publishing…" : targetItemId ? "Publish new version" : "Publish to library"}
          </Button>
        </DialogFooter>
      </form>
    </OrgModalFrame>
  );
}
