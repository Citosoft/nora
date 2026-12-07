import type { ObsidianBridge } from "@shared/ipc/types/obsidianGateway.types";

export function obsidianClient(): ObsidianBridge | null {
  return window.nora?.obsidian ?? null;
}
