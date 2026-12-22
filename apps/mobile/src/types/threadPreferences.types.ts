import type { RemoteSettings } from "@shared/types/remote-access/management.types";

export interface ThreadPreferencesState {
  /** The computer's settings with any change still being saved applied; null until they load. */
  settings: RemoteSettings | null;
  loading: boolean;
  loadError: string | null;
  saveError: string | null;
  change: (patch: Partial<RemoteSettings>) => void;
  reload: () => void;
}
