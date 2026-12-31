import { WORKSPACE_TOOLS } from "@/components/app/constants/workspaceTools";
import type { ComputerFeatures, RemoteHost } from "@/components/app/types/remoteRuntimes.types";
import type { RemoteToolId } from "@/components/app/types/remoteWorkbench.types";
import type { Experience } from "@shared/types/personalization/roles.types";

const THIS_COMPUTER: ComputerFeatures = { tools: WORKSPACE_TOOLS.map((tool) => tool.id), changes: true, terminalDock: true };

/** The tools that work on another computer; each needs its data read from there, through its workbench. */
export function remoteTools({ runtime: { offers } }: Pick<RemoteHost, "runtime">, experience: Experience): RemoteToolId[] {
  // Work layouts leave files and terminals out on this computer too.
  if (experience === "work") return [];
  return [...(offers.files ? ["files"] as const : []), ...(offers.terminals ? ["terminals"] as const : [])];
}

/** What the workspace frame may show for a computer. Anything missing would otherwise show this computer's data in its place. */
export function computerFeatures(host: Pick<RemoteHost, "runtime"> | null, experience: Experience): ComputerFeatures {
  if (!host) return THIS_COMPUTER;
  const tools = remoteTools(host, experience);
  return { tools, changes: tools.includes("files"), terminalDock: false };
}
