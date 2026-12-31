import type { ActiveTabStripCommands } from "@/components/app/types/titleBarTabStrip.types";

const registered = new Map<symbol, ActiveTabStripCommands>();

/**
 * Registers tab navigation/close handlers for a surface that owns the tab shortcuts. The latest one to register wins, and
 * when it goes the one beneath takes over again. Ownership tokens keep a stale unmount from clearing another's handlers.
 */
export function registerActiveTabStripCommands(owner: symbol, commands: ActiveTabStripCommands): void {
  registered.delete(owner);
  registered.set(owner, commands);
}

export function unregisterActiveTabStripCommands(owner: symbol): void {
  registered.delete(owner);
}

export function getActiveTabStripCommands(): ActiveTabStripCommands | null {
  return [...registered.values()].at(-1) ?? null;
}
