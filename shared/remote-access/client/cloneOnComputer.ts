import type { CloneOnComputerOptions } from "@shared/types/remote-access/client/computerWork.types";
import type { CloneState, WorkspacesRequest } from "@shared/types/remote-access/workspaces.types";
import { keepAsking } from "./keepAsking";

const POLL_MS = 1000;

/** Clones on another computer and follows it to the end. Returns the new workspace's ID, or rejects with the reason. */
export async function cloneOnComputer({ send, repository, parentPath, signal, onProgress, wait }: CloneOnComputerOptions): Promise<string> {
  const ask = async (request: WorkspacesRequest): Promise<{ cloneId: string; state: CloneState }> => {
    const response = await send(request);
    if (response.kind !== "clone") throw new Error("That computer returned an unexpected answer.");
    return response;
  };
  let { cloneId, state } = await ask({ kind: "clone", repository, parentPath });
  let cancelled = false;
  while (state.status === "running") {
    onProgress(state.detail);
    ({ state } = await keepAsking(async () => {
      const cancelling = signal.aborted && !cancelled;
      const answer = await ask({ kind: cancelling ? "cancel-clone" : "clone-status", cloneId });
      if (cancelling) cancelled = true;
      return answer;
    }, () => wait(POLL_MS)));
  }
  if (state.status === "failed") throw new Error(state.message);
  return state.workspaceId;
}
