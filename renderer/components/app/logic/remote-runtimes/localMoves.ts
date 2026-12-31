import type { LocalMove } from "@/components/app/types/remoteRuntimes.types";

/** Whether something opened on this computer takes the workspace back from another one, rather than only covering it. */
export function leavesOtherComputer({ browsing, projectChanged, toolOpened, threadOpened }: LocalMove): boolean {
  return !browsing || toolOpened || threadOpened || projectChanged;
}
