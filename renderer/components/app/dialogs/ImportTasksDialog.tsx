import { useCallback, useEffect, useMemo, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowUp, LoaderCircle, Plug, RefreshCw, Settings } from "lucide-react";
import { availableConnectors } from "@shared/connectors/access";
import type { ProviderBinding } from "@shared/types/conversation/contracts.types";
import { CONNECTOR_STATUS_BADGES } from "@/components/app/constants/connectorStatus";
import { DialogDismissProvider } from "@/components/app/context/dialogDismissContext";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { useNoraConnectors } from "@/components/app/hooks/useNoraConnectors";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { buildTaskImportPrompt, TASK_IMPORT_SCHEDULE_OPTIONS } from "@/components/app/logic/tasks/taskImportPrompt";
import { NativeProviderPicker } from "@/components/app/panels/conversations/NativeProviderPicker";
import { McpServerLogo } from "@/components/app/panels/settings/McpServerLogo";
import { Field } from "@/components/app/shared/Field";
import type { BindingOrigin } from "@/components/app/types/modelPicker.types";
import type {
  ImportTasksDialogProps,
  TaskImportSchedulePreset
} from "@/components/app/types/tasks/importDialog.types";
import { Button } from "@/components/ui/button";
import {
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

/** Interactive dialog to pick workspace connectors, a model, optional scope, and repeatable sync cadence to import tasks via Nora. */
export function ImportTasksDialog({
  open,
  projectId,
  workspaceName,
  onOpenChange,
  onOpenConnectorSettings,
  onLaunch
}: ImportTasksDialogProps) {
  const native = useNativeRuntimePorts();
  const connectors = useNoraConnectors();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [instructions, setInstructions] = useState("");
  const [schedulePreset, setSchedulePreset] = useState<TaskImportSchedulePreset>("ask");
  const [provider, setProviderState] = useState<ProviderBinding | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nativeWorkspace = useMemo(
    () => native.boot.workspaces.find((entry) => entry.id === projectId) ?? null,
    [native.boot.workspaces, projectId]
  );

  const workspaceConnectors = useMemo(
    () =>
      nativeWorkspace
        ? availableConnectors(connectors.connectors ?? [], { workspaceId: nativeWorkspace.id, botId: null })
        : [],
    [connectors.connectors, nativeWorkspace]
  );

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setInstructions("");
    setSchedulePreset("ask");
    setProviderState(null);
    setIsSubmitting(false);
    setError(null);
    setSelectedIds(workspaceConnectors.length === 1 && workspaceConnectors[0] ? [workspaceConnectors[0].id] : []);
  }, [open, projectId]);

  useEffect(() => {
    if (!open) return;
    const valid = new Set(workspaceConnectors.map((connector) => connector.id));
    setSelectedIds((current) => {
      const filtered = current.filter((id) => valid.has(id));
      if (filtered.length === 0 && workspaceConnectors.length === 1 && workspaceConnectors[0]) {
        return [workspaceConnectors[0].id];
      }
      return filtered.length === current.length ? current : filtered;
    });
  }, [open, workspaceConnectors]);

  const setProvider = useCallback((binding: ProviderBinding | null, origin: BindingOrigin) => {
    setProviderState(origin === "chosen" ? binding : null);
  }, []);

  const filteredConnectors = useMemo(() => {
    const trimmed = query.trim().toLocaleLowerCase();
    if (!trimmed) return workspaceConnectors;
    return workspaceConnectors.filter((connector) => connector.name.toLocaleLowerCase().includes(trimmed));
  }, [query, workspaceConnectors]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedConnectors = useMemo(
    () => workspaceConnectors.filter((connector) => selectedSet.has(connector.id)),
    [selectedSet, workspaceConnectors]
  );
  const selectedSchedule =
    TASK_IMPORT_SCHEDULE_OPTIONS.find((option) => option.id === schedulePreset) ?? TASK_IMPORT_SCHEDULE_OPTIONS[0];
  const canSubmit = Boolean(projectId && selectedConnectors.length > 0 && !isSubmitting);

  const toggleConnector = (id: string): void => {
    setError(null);
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]
    );
  };

  const handleSubmit = async (): Promise<void> => {
    if (!projectId || !selectedConnectors.length || isSubmitting) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const prompt = buildTaskImportPrompt({
        workspaceName,
        connectors: selectedConnectors,
        instructions,
        schedulePreset
      });
      await onLaunch({
        projectId,
        connectorIds: selectedConnectors.map((connector) => connector.id),
        prompt,
        provider
      });
      onOpenChange(false);
    } catch (cause: unknown) {
      setError(readIpcErrorMessage(cause, "Could not start the task import thread."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!isSubmitting) onOpenChange(next);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="glass-modal-overlay fixed inset-0 z-[30000] bg-background/80 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[30001] -translate-x-1/2 -translate-y-1/2 focus:outline-none">
          <DialogContent
            onClose={() => {
              if (!isSubmitting) onOpenChange(false);
            }}
            headerTitle={<Dialog.Title>Import tasks from connectors</Dialog.Title>}
            className="sm:max-w-xl"
          >
            <DialogDismissProvider onDismiss={() => onOpenChange(false)}>
              <DialogHeader>
                <Dialog.Description className="text-sm text-muted-foreground">
                  Choose one or more connectors. Nora will discover their tools, ask clarifying questions if the scope is unclear, and save a repeatable direct-MCP import source that syncs new tasks without needing a model.
                </Dialog.Description>
              </DialogHeader>

              <form
                className="flex min-h-0 flex-1 flex-col"
                onSubmit={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  void handleSubmit();
                }}
              >
          <DialogBody className="space-y-4">
            <Field label="Connectors">
              <div className="space-y-2">
                {workspaceConnectors.length > 5 && (
                  <Input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Filter connectors…"
                    aria-label="Filter connectors"
                    className="h-8 text-xs"
                    disabled={isSubmitting}
                  />
                )}

                {connectors.loadError && (
                  <p role="alert" className="text-xs text-destructive">
                    {connectors.loadError}
                  </p>
                )}

                {connectors.connectors === null && !connectors.loadError ? (
                  <div role="status" className="flex items-center gap-2 rounded-lg border border-border/60 px-3 py-4 text-xs text-muted-foreground">
                    <LoaderCircle className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />
                    Loading connectors…
                  </div>
                ) : workspaceConnectors.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-border/70 px-4 py-5 text-center">
                    <Plug className="mx-auto size-5 text-muted-foreground/70" aria-hidden="true" />
                    <p className="mt-2 text-xs font-medium text-foreground">No connectors enabled for this workspace</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Add a connector such as Linear, Jira, Notion, or Asana in MCP Servers settings to import tasks.
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-3 h-8 gap-1.5 text-xs"
                      onClick={() => {
                        onOpenChange(false);
                        onOpenConnectorSettings();
                      }}
                    >
                      <Settings className="size-3.5" aria-hidden="true" />
                      Open MCP Servers
                    </Button>
                  </div>
                ) : filteredConnectors.length === 0 ? (
                  <p className="rounded-lg border border-border/60 px-3 py-3 text-xs text-muted-foreground">
                    No matching connectors.
                  </p>
                ) : (
                  <ul
                    aria-label="Workspace connectors"
                    className="max-h-44 divide-y divide-border/50 overflow-y-auto rounded-lg border border-border/60"
                  >
                    {filteredConnectors.map((connector) => {
                      const checked = selectedSet.has(connector.id);
                      const statusInfo = CONNECTOR_STATUS_BADGES[connector.status];
                      const pendingAction = connectors.pending(connector.id);
                      const needsSignIn = connector.status === "needs-auth";
                      return (
                        <li key={connector.id} className="flex items-center gap-2.5 px-3 py-2 transition-colors hover:bg-muted/35">
                          <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={isSubmitting}
                              onChange={() => toggleConnector(connector.id)}
                              className="form-control-surface size-3.5 shrink-0 rounded border accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            />
                            <McpServerLogo logo={connector.logo} />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-xs font-medium text-foreground">{connector.name}</span>
                              <span className="block truncate text-[11px] text-muted-foreground">{statusInfo.label}</span>
                            </span>
                          </label>
                          {needsSignIn && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 shrink-0 text-xs"
                              disabled={Boolean(pendingAction) || isSubmitting}
                              onClick={() => connectors.signIn(connector.id)}
                            >
                              {pendingAction === "sign-in" ? "Signing in…" : "Sign in"}
                            </Button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}

                {workspaceConnectors.length > 0 && (
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>
                      {selectedConnectors.length === 0
                        ? "Select at least one connector"
                        : `${selectedConnectors.length} ${selectedConnectors.length === 1 ? "connector" : "connectors"} selected`}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onOpenChange(false);
                        onOpenConnectorSettings();
                      }}
                      className="text-muted-foreground underline-offset-2 transition-colors hover:text-foreground hover:underline"
                    >
                      Manage connectors
                    </button>
                  </div>
                )}
              </div>
            </Field>

            <Field label="What to import (optional)">
              <Textarea
                aria-label="What to import"
                value={instructions}
                onChange={(event) => {
                  setInstructions(event.target.value);
                  setError(null);
                }}
                placeholder="e.g. My assigned Linear issues in the current cycle, or action items from our sprint doc. Leave blank and Nora will inspect the connector and ask questions."
                className="min-h-24 resize-y text-xs"
                disabled={isSubmitting}
              />
            </Field>

            <Field label="Repeatable sync">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <RefreshCw className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <Select
                    aria-label="Repeatable sync schedule"
                    value={schedulePreset}
                    disabled={isSubmitting}
                    onChange={(event) => {
                      const next = event.target.value as TaskImportSchedulePreset;
                      setSchedulePreset(next);
                    }}
                    className="h-8 flex-1 text-xs"
                  >
                    {TASK_IMPORT_SCHEDULE_OPTIONS.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </Select>
                </div>
                {selectedSchedule && (
                  <p className="text-[11px] text-muted-foreground">{selectedSchedule.summary}</p>
                )}
              </div>
            </Field>

            {nativeWorkspace && (
              <Field label="Model">
                <div className="rounded-lg border border-border/60 bg-muted/20 px-2.5 py-2">
                  <NativeProviderPicker
                    state={native.boot}
                    workspace={nativeWorkspace}
                    client={native.store.client}
                    locked={null}
                    initial={null}
                    onBinding={setProvider}
                  />
                </div>
              </Field>
            )}

            {error && (
              <p role="alert" className="text-xs text-destructive">
                {error}
              </p>
            )}
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canSubmit} className="gap-1.5">
              {isSubmitting ? (
                <LoaderCircle className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />
              ) : (
                <ArrowUp className="size-3.5" aria-hidden="true" />
              )}
              <span>{isSubmitting ? "Starting import…" : "Start import"}</span>
            </Button>
          </DialogFooter>
              </form>
            </DialogDismissProvider>
          </DialogContent>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
