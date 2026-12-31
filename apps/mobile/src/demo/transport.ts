import type { RealtimeServerMessage } from "@shared/types/remote-access/runtimeApi.types";
import { realtimeClientMessageSchema } from "@shared/remote-access/runtimeApi";
import type { DemoConnection, DemoRuntime } from "@/types/demo.types";
import type { RealtimeSocketFactory } from "@shared/types/remote-access/client/realtime.types";
import type { RuntimeClient } from "@shared/types/remote-access/client/runtimeClient.types";

const AUTH_LIFETIME_MS = 3_600_000;

/** The demo client behind the simulated connection: every request fails while it is down. */
export function connectDemoClient(client: RuntimeClient, connection: DemoConnection): RuntimeClient {
  return new Proxy(client, {
    get(target, key, receiver) {
      const member: unknown = Reflect.get(target, key, receiver);
      if (typeof member !== "function" || key === "realtimeUrl") return member;
      return async (...args: unknown[]): Promise<unknown> => {
        await connection.request();
        return Reflect.apply(member, target, args);
      };
    }
  });
}

/** Speaks the runtime's realtime protocol in memory, so the demo reconnects and catches up with the app's real connection code. */
export function createDemoSocketFactory(runtime: DemoRuntime, connection: DemoConnection): RealtimeSocketFactory {
  return (_url, handlers) => {
    let open = true;
    let stopEvents: (() => void) | null = null;
    const reply = (message: RealtimeServerMessage): void => { if (open) handlers.onMessage(JSON.stringify(message)); };
    const authExpiresAt = (): string => new Date(Date.now() + AUTH_LIFETIME_MS).toISOString();
    const shut = (): void => {
      open = false;
      stopEvents?.();
      stopConnection();
    };
    const failIfDown = (): boolean => {
      const code = connection.closeCode();
      if (code === null || !open) return false;
      shut();
      handlers.onClose(code, "");
      return true;
    };
    const stopConnection = connection.subscribe(failIfDown);
    // A real socket never calls back before its creator has it.
    void Promise.resolve().then(() => { if (open && !failIfDown()) handlers.onOpen(); });

    const subscribeToEvents = async (): Promise<void> => {
      const { cursor } = await runtime.client.info();
      if (!open) return;
      // `ready` first: its cursor tells the client what it missed, and only newer events follow.
      reply({ type: "ready", cursor, authExpiresAt: authExpiresAt() });
      stopEvents?.();
      stopEvents = runtime.subscribe((events) => { for (const event of events) reply({ type: "event", event }); });
    };
    return {
      send(data) {
        if (!open) return;
        const message = realtimeClientMessageSchema.parse(JSON.parse(data));
        if (message.type === "subscribe") void subscribeToEvents();
        else reply(message.type === "ping" ? { type: "pong" } : { type: "authenticated", authExpiresAt: authExpiresAt() });
      },
      close: shut
    };
  };
}
