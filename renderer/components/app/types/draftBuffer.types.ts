/** Batches local edits before they reach shared state; external replacements supersede pending edits. */
export interface DraftBuffer {
  /** Notes that the local text changed. It is only read when the edit is published. */
  changed(): void;
  receive(text: string): void;
  /** Publishes any pending edit now. */
  flush(): void;
  /** Drops the pending publish without sending it. */
  cancel(): void;
}

export interface DraftBufferDeps {
  value: string;
  read(): string;
  publish(text: string): void;
  replace(text: string): void;
}
