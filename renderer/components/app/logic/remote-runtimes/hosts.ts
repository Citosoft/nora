import { NORA_RELAY_NAME } from "@shared/remote-access/constants";
import type { ThreadWorkspaceStore } from "@/components/app/types/thread-workspace/state.types";
import type { RemoteRuntime } from "@shared/types/remote-access/remoteRuntimes.types";
import type { WorkspaceSidebarView } from "@/components/app/types/workspaceNavigation.types";
import type { ComputerSidebarMode, ItemComputer, RemoteHost, RemoteHostReading, RemoteRuntimesState } from "@/components/app/types/remoteRuntimes.types";
import { listedWorkspaces, startingWorkspaceId } from "./ownWorkspaces";

/** Whether a view shows the chosen computer, rather than every computer's items or only this one's. */
export function belongsToComputer(mode: WorkspaceSidebarView): mode is ComputerSidebarMode {
  return mode === "threads" || mode === "bots";
}

export function activeRemoteHost(state: RemoteRuntimesState): RemoteHost | null {
  return state.hosts.find((host) => host.runtime.runtimeId === state.activeId) ?? null;
}

/** The computer whose workspace is chosen, even while another view covers it. */
export function selectedRemoteHost(state: RemoteRuntimesState): RemoteHost | null {
  return state.hosts.find((host) => host.runtime.runtimeId === state.selectedId) ?? null;
}

/** A connection that is not working, in a word; null while it is. */
export function connectionProblem({ status }: Pick<RemoteRuntime["connection"], "status">): string | null {
  switch (status) {
    case "connecting": return "Connecting…";
    case "offline": return "Offline";
    case "blocked": return "Unavailable";
    case "online": return null;
  }
}

/** What to say about a computer beside its name; null while it is connected and ready. */
export function remoteHostStatus({ runtime, content, error }: RemoteHostReading): { label: string; detail: string | null } | null {
  const { connection, sharesName } = runtime;
  const label = connectionProblem(connection);
  if (label) {
    const message = "message" in connection ? connection.message : null;
    return { label, detail: connection.status === "offline" && sharesName
      ? `${message} It has the same name as this computer, so it may be an old registration of it.` : message };
  }
  if (error) return { label: "Unavailable", detail: error };
  return content ? null : { label: "Loading…", detail: null };
}

/** A computer's row in Settings, where a connected one also says how many workspaces it has. */
export function presentOtherComputer(host: RemoteHostReading): { status: string; detail: string | null } {
  const problem = remoteHostStatus(host);
  if (problem) return { status: problem.label, detail: problem.detail };
  const count = listedWorkspaces(host.content?.boot.workspaces ?? []).length;
  return { status: `Connected · ${count || "no"} ${count === 1 ? "workspace" : "workspaces"}${count ? "" : " yet"}`, detail: null };
}

/** The workspace to show when a computer is opened by its name; null while it cannot be opened. */
export function landingWorkspaceId({ runtime, content }: RemoteHostReading): string | null {
  if (!content || !isRemoteOnline(runtime)) return null;
  return startingWorkspaceId(content.boot.workspaces, content.threads.snapshot().layout.focusedWorkspaceId);
}

/** A connected desktop is turned off on it instead, but a server has nobody at it to do that. */
export function canRemoveComputer({ environment, connection }: Pick<RemoteRuntime, "environment" | "connection">): boolean {
  return environment === "server" || connection.status === "offline";
}

/** What removing a computer does and leaves alone, and how to undo it. */
export function removalEffect(name: string, environment: RemoteRuntime["environment"], uninstall: boolean): string {
  if (environment !== "server") return `This takes ${name} off your account on all your devices. Nothing on that computer is deleted. To add it again, turn ${NORA_RELAY_NAME} off and on there.`;
  return uninstall
    ? `This takes ${name} off your account, stops any agents working there and uninstalls Nora. Its threads, settings and workspaces stay on the server, and come back if you add it again.`
    : `This takes ${name} off your account and disconnects all your devices from it. Nora, its workspaces and any agents working there stay on the server. You can add it again in Settings → Devices.`;
}

/** What to say about the list as a whole; null when the computers in it speak for themselves. */
export function otherComputersNotice({ status, message, hosts }: RemoteRuntimesState): string | null {
  switch (status) {
    case "signed-out": return "Sign in to your Nora account to see your other computers.";
    case "error": return message ?? "Your other computers could not be listed.";
    case "idle":
    case "loading": return hosts.length ? null : "Looking for your other computers…";
    case "ready": return hosts.length ? null : `None yet. Turn on ${NORA_RELAY_NAME} on another computer signed in to the same account and it appears here.`;
  }
}

/** Threads can be read and controlled only over a live connection. */
export function isRemoteOnline(runtime: Pick<RemoteRuntime, "connection">): boolean {
  return runtime.connection.status === "online";
}

/** What a list shared by every computer shows about where an item is. */
export function itemComputer({ runtime, content }: RemoteHost): ItemComputer {
  return { runtimeId: runtime.runtimeId, name: runtime.name, online: isRemoteOnline(runtime), ready: content !== null };
}

/** Starts a draft in the workspace on screen, unless that is the computer's own Personal and it has others. */
export function openRemoteDraft(threads: ThreadWorkspaceStore): void {
  const { boot, layout } = threads.snapshot();
  const workspaceId = startingWorkspaceId(boot.workspaces, layout.focusedWorkspaceId);
  if (workspaceId) threads.openDraft({ workspaceId });
}
