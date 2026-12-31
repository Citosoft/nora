import { SoftwareUpdatesProvider } from "@/components/app/context/softwareUpdatesContext";
import { RemoteRuntimesProvider } from "@/components/app/context/remoteRuntimesContext";
import { defaultExperience, effectiveExperience } from "@shared/personalization/experience";
import { AssistantSetup } from "../panels/personalization/AssistantSetup";
import { WorkSetup } from "../panels/personalization/WorkSetup";
import { launchThreadDraft } from "@/components/app/logic/thread-workspace/launchDraft";
import { noraToolsStatus } from "@shared/nora-tools/catalog";
import { materializeLegacyContext } from "@/components/app/logic/thread-workspace/legacyContext";
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { NativeRuntimeContext } from "@/components/app/context/nativeRuntimeContext";
import { nativePersonalizationClient } from "@/components/app/clients/nativeRuntimeClient";
import { inboxClient } from "@/components/app/clients/inboxClient";
import { createInboxStore } from "@/components/app/logic/inbox/store";
import { createLiveConversationClient } from "@/components/app/clients/liveConversationClient";
import { createThreadWorkspaceStore } from "@/components/app/logic/thread-workspace/store";
import { createThreadLayoutPersistence } from "@/components/app/logic/thread-workspace/persistence";
import { RoleOnboarding } from "@/components/app/panels/personalization/RoleOnboarding";
import { ThreadWorkspaceComposition } from "./ThreadWorkspaceComposition";
import { SetupWindowShell } from "./SetupWindowShell";
import { DotTerrain } from "@/components/app/shared/DotTerrain";
import type { NativeBoot, PersonalizationRequest } from "@shared/ipc/types/personalizationGateway.types";
import type { NativeRuntimeProviderProps, NativeRuntimePorts, ThreadLaunchInput } from "@/components/app/types/thread-workspace/runtime.types";
import type { FavoriteModelsPort } from "@/components/app/types/modelPicker.types";
import type { ThreadModelDefault } from "@shared/types/personalization/threadModel.types";
import { FavoriteModelsContext } from "@/components/app/context/favoriteModelsContext";
import { InboxContext } from "@/components/app/context/inboxContext";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";

const NO_FAVORITES: readonly ThreadModelDefault[] = [];

/** Installs the native owner inside Nora's existing application, without rendering another shell. */
export function NativeRuntimeProvider({ children }: NativeRuntimeProviderProps) {
  const [boot, setBoot] = useState<NativeBoot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [setup, setSetup] = useState<"account" | "assistant" | null>(null);
  const [busy, setBusy] = useState(false);
  const request = useCallback(async (input: PersonalizationRequest): Promise<NativeBoot> => {
    const next = await nativePersonalizationClient.request(input); setBoot(next); return next;
  }, []);
  const reload = useCallback(() => { setError(null); void request({ kind: "boot" }).catch((cause: unknown) => setError(readIpcErrorMessage(cause, "Nora could not connect to its execution host."))); }, [request]);
  useEffect(reload, [reload]);
  // Changes made outside this window, such as a bot created by a thread, arrive as pushed state.
  useEffect(() => nativePersonalizationClient.onChanged(setBoot), []);
  const environmentId = boot?.environmentId;
  // One inbox for the window: the Inbox view, the waiting-requests tray and the thread list's unread dots all read it.
  const inbox = useMemo(() => createInboxStore({ client: inboxClient }), []);
  useEffect(() => inbox.start(), [inbox]);
  const store = useMemo(() => environmentId ? createThreadWorkspaceStore({ boot: { environmentId, cursor: 0, providers: [], workspaces: [], sharedBots: [], noraTools: noraToolsStatus("idle"),
    personalization: { defaultRole: null, workspaceRoles: {} } }, client: createLiveConversationClient(environmentId, () => true), unread: inbox,
    persistence: createThreadLayoutPersistence(localStorage, environmentId), nextId: () => crypto.randomUUID(), now: () => new Date().toISOString() }) : null, [environmentId, inbox]);
  // Supply the real boot cursor before the thread workspace starts its event subscription.
  useLayoutEffect(() => { if (store && boot) store.updateBoot(boot); }, [store, boot]);
  const launch = useCallback(async (input: ThreadLaunchInput = {}): Promise<string | null> => {
    if (!store) return null;
    const next = input.projectId ? await request({ kind: "register-workspace", projectId: input.projectId }) : await request({ kind: "boot" });
    store.updateBoot(next);
    const workspace = input.projectId ? next.workspaces.find((entry) => entry.id === input.projectId)
      : next.workspaces.find((entry) => entry.id === store.snapshot().layout.focusedWorkspaceId) ?? next.workspaces.find((entry) => entry.kind === "personal");
    if (!workspace) throw new Error("Choose an available workspace on the owning execution host.");
    const context = input.contextSelections?.length ? await materializeLegacyContext(input.contextSelections) : "";
    const text = [input.text, context].filter(Boolean).join("\n\n");
    return launchThreadDraft(store, { source: input.source, workspaceId: workspace.id, ...(text ? { text } : {}), ...(input.group ? { group: input.group } : {}), ...(input.provider ? { provider: input.provider } : {}) }, input.submit);
  }, [store, request]);
  const ports = useMemo<NativeRuntimePorts | null>(() => store && boot ? { store, boot, request, launch } : null, [store, boot, request, launch]);
  const favoriteModels = useMemo<FavoriteModelsPort>(() => ({
    models: boot?.personalization.favoriteModels ?? NO_FAVORITES,
    async setFavorite(model, favorite) { await request({ kind: "set-favorite-model", model, favorite }); }
  }), [boot, request]);
  if (!boot || !ports) return <SetupWindowShell><div role={error ? "alert" : "status"} className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-sm"><p>{error ?? "Opening Nora…"}</p>{error && <Button onClick={reload}>Reconnect</Button>}</div></SetupWindowShell>;
  if (!boot.personalization.defaultRole) return <SetupWindowShell backdrop={<DotTerrain className="size-full" clearing />}><RoleOnboarding busy={busy} error={error} onComplete={async (role) => {
    if (busy) return; setBusy(true); setError(null);
    try { setSetup(defaultExperience(role) === "work" ? "account" : null); await request({ kind: "onboard", role }); }
    catch (cause) { setError(readIpcErrorMessage(cause, "Setup could not be saved. Try again.")); }
    finally { setBusy(false); }
  }} /></SetupWindowShell>;
  if (setup && effectiveExperience(boot.personalization) === "work") return <NativeRuntimeContext.Provider value={ports}>
    <SetupWindowShell><div className="m-auto w-full max-w-xl overflow-auto p-6">
      {setup === "account" ? <WorkSetup onDone={() => setSetup("assistant")} /> : <>
        <AssistantSetup onSavingChange={setBusy} />
        <div className="mx-auto mt-6 flex max-w-md justify-end">
          <Button disabled={busy} onClick={() => setSetup(null)}>
            {boot.personalization.noraChatModel ? "Continue" : "Skip for now"}
          </Button>
        </div>
      </>}
    </div></SetupWindowShell>
  </NativeRuntimeContext.Provider>;
  return <NativeRuntimeContext.Provider value={ports}><InboxContext.Provider value={inbox}><FavoriteModelsContext.Provider value={favoriteModels}>
    <ThreadWorkspaceComposition store={ports.store}><RemoteRuntimesProvider><SoftwareUpdatesProvider>{children}</SoftwareUpdatesProvider></RemoteRuntimesProvider></ThreadWorkspaceComposition>
  </FavoriteModelsContext.Provider></InboxContext.Provider></NativeRuntimeContext.Provider>;
}
