const STORAGE_KEY = "nora-server-bots-trial-start-seen:v1";
const listeners = new Set<() => void>();

/** Which trial's start notice was dismissed on this computer. The Bots sidebar and Bots home both show it, so both follow this. */
export const trialStartSeen = {
  read: (): string | null => window.localStorage.getItem(STORAGE_KEY),
  dismiss(endsAt: string): void {
    window.localStorage.setItem(STORAGE_KEY, endsAt);
    for (const listener of listeners) listener();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }
};
