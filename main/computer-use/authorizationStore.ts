import type { AuthorizedWindowGrant, ComputerUseGrantScope } from "@shared/types/computer-use/computerUse.types";
import type { ComputerUseAuthStore } from "@main/types/computer-use/driver.types";

export interface ComputerUseAuthStoreOptions {
  now?: () => string;
  onChanged?: (grants: AuthorizedWindowGrant[]) => void;
}

/**
 * In-memory per-window authorization store. Grants are scoped to either a single thread or the current Nora session
 * and are never persisted across app restarts.
 */
export function createComputerUseAuthStore(options: ComputerUseAuthStoreOptions = {}): ComputerUseAuthStore {
  const now = options.now ?? (() => new Date().toISOString());
  const grants = new Map<string, AuthorizedWindowGrant>();

  function grantKey(windowId: string, scope: ComputerUseGrantScope, conversationId?: string): string {
    return scope === "session" ? `session:${windowId}` : `thread:${conversationId ?? ""}:${windowId}`;
  }

  function listGrants(): AuthorizedWindowGrant[] {
    return [...grants.values()];
  }

  function notify(): void {
    options.onChanged?.(listGrants());
  }

  return {
    isAuthorized(windowId, conversationId) {
      return grants.has(grantKey(windowId, "session")) || grants.has(grantKey(windowId, "thread", conversationId));
    },

    grant({ windowId, appName, windowTitle, scope, conversationId }) {
      const entry: AuthorizedWindowGrant = {
        windowId,
        appName,
        windowTitle,
        scope,
        ...(scope === "thread" && conversationId ? { conversationId } : {}),
        grantedAt: now()
      };
      if (scope === "session") {
        // A session grant supersedes any narrower thread-only grants for the same window.
        for (const [key, existing] of grants.entries()) {
          if (existing.windowId === windowId) grants.delete(key);
        }
      }
      grants.set(grantKey(windowId, scope, conversationId), entry);
      notify();
      return entry;
    },

    revokeWindow(windowId) {
      let removed = false;
      for (const [key, existing] of grants.entries()) {
        if (existing.windowId === windowId) {
          grants.delete(key);
          removed = true;
        }
      }
      if (removed) notify();
      return removed;
    },

    revokeAll() {
      if (grants.size === 0) return;
      grants.clear();
      notify();
    },

    clearConversation(conversationId) {
      let removed = false;
      for (const [key, existing] of grants.entries()) {
        if (existing.scope === "thread" && existing.conversationId === conversationId) {
          grants.delete(key);
          removed = true;
        }
      }
      if (removed) notify();
    },

    listGrants
  };
}
