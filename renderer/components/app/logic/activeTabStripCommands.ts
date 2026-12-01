import type { ActiveTabStripCommands } from "@/components/app/types/titleBarTabStrip.types";

let currentOwner: symbol | null = null;
let currentCommands: ActiveTabStripCommands | null = null;

/**
 * Registers tab navigation/close handlers for whichever mode currently owns the title-bar tab strip.
 * Ownership tokens prevent a stale unmount/deactivate effect from clearing a newly activated mode's handlers.
 */
export function registerActiveTabStripCommands(owner: symbol, commands: ActiveTabStripCommands): void {
  currentOwner = owner;
  currentCommands = commands;
}

export function unregisterActiveTabStripCommands(owner: symbol): void {
  if (currentOwner !== owner) {
    return;
  }
  currentOwner = null;
  currentCommands = null;
}

export function getActiveTabStripCommands(): ActiveTabStripCommands | null {
  return currentCommands;
}
