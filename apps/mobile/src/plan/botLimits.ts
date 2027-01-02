import type { RuntimeInfo } from "@shared/types/remote-access/runtimeApi.types";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import type { BotLimits, BotLimitsDeps } from "@/types/botLimits.types";
import { createServerBots } from "@shared/remote-access/client/serverBots";

/** Only servers list this; a desktop's bots are never limited. */
export const hasLimitedBots = (info: RuntimeInfo | null): boolean => info?.capabilities.includes("bots.allowance") ?? false;

const isConnected = (session: RuntimeSession): boolean => {
  const { info, connection } = session.getSnapshot();
  return info.status === "ready" && hasLimitedBots(info.value) && (connection.kind === "live" || connection.kind === "catching-up");
};

export function createBotLimits({ access, onBotsChanged }: BotLimitsDeps): BotLimits {
  const followed = new Map<string, { session: RuntimeSession; stop: () => void }>();
  const listeners = new Set<() => void>();
  let controller = new AbortController();
  const serverBots = createServerBots({ onChanged: () => { for (const listener of [...listeners]) listener(); },
    servers: () => [...followed.values()].filter(({ session }) => isConnected(session)).map(({ session }) => ({ setBotAllowance: (request) => session.client.botAllowance(request) })) });
  // The plan is read each time rather than remembered, because a phone stays open for days and an old answer would undo a subscription.
  const refresh = (): void => { void serverBots.refresh(access, controller.signal); };

  return {
    getPlan: serverBots.plan,
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    follow(session) {
      followed.get(session.runtimeId)?.stop();
      let connected = false;
      const stopSession = session.subscribe(() => {
        const now = isConnected(session);
        if (now && !connected) refresh();
        connected = now;
      });
      const stopBots = onBotsChanged(session.runtimeId, () => { if (isConnected(session)) refresh(); });
      followed.set(session.runtimeId, { session, stop() { stopSession(); stopBots(); } });
      return session;
    },
    refresh,
    stop() {
      controller.abort();
      controller = new AbortController();
      for (const { stop } of followed.values()) stop();
      followed.clear();
      serverBots.forget();
    }
  };
}
