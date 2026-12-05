import type { ThreadReference } from "@shared/types/conversation/references.types";

/** Hover text for a referenced chat: which chat, and when its snapshot was taken. */
export function referenceChipTitle(reference: ThreadReference): string {
  return `${reference.title} · Snapshot captured ${new Date(reference.capturedAt).toLocaleString()}`;
}
