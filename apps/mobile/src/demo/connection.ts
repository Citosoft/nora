import { NORA_RELAY_NAME, REALTIME_CLOSE_CODES } from "@shared/remote-access/constants";
import type { DemoConnection, DemoConnectionId, DemoConnectionOption } from "@/types/demo.types";
import type { RequestFailure } from "@shared/types/remote-access/client/http.types";
import type { ScheduleTimer } from "@shared/types/remote-access/client/realtime.types";
import { RemoteRequestError } from "@shared/remote-access/client/remoteRequestError";
import { scheduleTimer } from "@shared/remote-access/client/webSocketFactory";

/** How long "Brief drop" stays down: long enough to see one failed retry before it recovers by itself. */
const BRIEF_DROP_MS = 6_000;
/** A failed request takes a moment, as a real one does, so buttons show their busy state. */
const FAILURE_DELAY_MS = 500;
/** What a browser or phone reports when a socket dies without a closing handshake. */
const ABNORMAL_CLOSE = 1006;

export const demoConnectionOptions: readonly DemoConnectionOption[] = [
  { id: "online", label: "Connected", icon: "checkmark-circle-outline", tone: "active" },
  { id: "brief-drop", label: "Brief drop", icon: "pulse-outline", tone: "attention" },
  { id: "computer-off", label: "Computer offline", icon: "power-outline", tone: "danger" },
  { id: "relay-paused", label: `${NORA_RELAY_NAME} paused`, icon: "pause-circle-outline", tone: "attention" },
  { id: "access-removed", label: "Access removed", icon: "lock-closed-outline", tone: "danger" }
];

/** What each problem looks like from the phone: how requests fail and how the live socket closes. */
const problems: Record<Exclude<DemoConnectionId, "online">, { failure: RequestFailure<string>; closeCode: number }> = {
  "brief-drop": { failure: { kind: "network", message: "Simulated" }, closeCode: ABNORMAL_CLOSE },
  // The tunnel answers with its own error page while the computer is off.
  "computer-off": { failure: { kind: "http", status: 530 }, closeCode: ABNORMAL_CLOSE },
  "relay-paused": { failure: { kind: "api", status: 503, code: "unavailable", message: "Simulated" }, closeCode: REALTIME_CLOSE_CODES.unavailable },
  "access-removed": { failure: { kind: "api", status: 403, code: "forbidden", message: "Simulated" }, closeCode: REALTIME_CLOSE_CODES.forbidden }
};

/** The demo computer's connection, which the user can break to see how the app copes. */
export function createDemoConnection(schedule: ScheduleTimer = scheduleTimer): DemoConnection {
  const listeners = new Set<() => void>();
  let current: DemoConnectionId = "online";
  let cancelRecovery: (() => void) | null = null;
  const set = (next: DemoConnectionId): void => {
    cancelRecovery?.();
    cancelRecovery = next === "brief-drop" ? schedule(() => set("online"), BRIEF_DROP_MS) : null;
    if (next === current) return;
    current = next;
    for (const listener of [...listeners]) listener();
  };
  return {
    current: () => current,
    set,
    closeCode: () => current === "online" ? null : problems[current].closeCode,
    async request() {
      if (current === "online") return;
      const { failure } = problems[current];
      await new Promise<void>((resolve) => { schedule(resolve, FAILURE_DELAY_MS); });
      throw new RemoteRequestError("runtime", failure);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    dispose() {
      cancelRecovery?.();
      listeners.clear();
    }
  };
}
