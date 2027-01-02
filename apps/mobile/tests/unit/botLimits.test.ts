import { describe, expect, it, vi } from "vitest";
import { createBotLimits } from "@/plan/botLimits";
import type { AccountPlan, ServerBots } from "@shared/types/remote-access/plan.types";
import type { RuntimeCapability } from "@shared/types/remote-access/runtimeApi.types";
import type { RuntimeSession, RuntimeSessionSnapshot } from "@shared/types/remote-access/client/runtimeSession.types";

const ENDS_AT = "2027-01-15T10:00:00.000Z";
const planOf = (serverBots: ServerBots): AccountPlan => ({ plan: "free", maxRuntimes: 3, serverBots, upgradeUrl: null });

function setup(capabilities: RuntimeCapability[] = ["bots.allowance"]) {
  const told: (string | null)[] = [];
  const state = { bots: 0, plan: planOf({ kind: "trial-available", days: 14 }), trials: 0 };
  let botsChanged = (): void => undefined;
  let changed = (): void => undefined;
  let connection: RuntimeSessionSnapshot["connection"] = { kind: "idle" };
  const session = { runtimeId: "server-1", client: { botAllowance: async ({ until }: { until: string | null }) => { told.push(until); return { bots: state.bots }; } },
    getSnapshot: () => ({ info: { status: "ready", value: { capabilities } }, connection }),
    subscribe: (listener: () => void) => { changed = listener; return () => { changed = () => undefined; }; } } as unknown as RuntimeSession;
  const limits = createBotLimits({ onBotsChanged: (_id, listener) => { botsChanged = listener; return () => undefined; },
    access: { plan: async () => state.plan, startServerBotsTrial: async () => { state.trials += 1; return state.plan = planOf({ kind: "trial", endsAt: ENDS_AT }); } } });
  limits.follow(session);
  const connect = (live: boolean): void => { connection = live ? { kind: "live" } : { kind: "idle" }; changed(); };
  return { limits, told, state, connect, botsChanged: () => botsChanged() };
}

describe("bot limits on servers", () => {
  it("starts the trial with the first bot and passes the end date on", async () => {
    const f = setup();
    f.connect(true);
    await expect.poll(() => f.told).toEqual([null]);
    expect(f.state.trials).toBe(0);
    f.state.bots = 1;
    f.botsChanged();
    await expect.poll(() => f.told.at(-1)).toBe(ENDS_AT);
    expect(f.state.trials).toBe(1);
    expect(f.limits.getPlan()?.serverBots.kind).toBe("trial");
  });
  it("uses the plan as it is when a server comes back, so a subscription made elsewhere lifts the limit", async () => {
    const f = setup();
    f.state.plan = planOf({ kind: "trial", endsAt: ENDS_AT });
    f.connect(true);
    await expect.poll(() => f.told).toEqual([ENDS_AT]);
    f.connect(false);
    f.state.plan = { ...planOf({ kind: "unlimited" }), plan: "plus" };
    f.connect(true);
    await expect.poll(() => f.told.at(-1)).toBeNull();
  });
  it("never limits a desktop, and stops with the account", async () => {
    const desktop = setup([]);
    desktop.connect(true);
    const f = setup();
    f.limits.stop();
    f.connect(true);
    await vi.waitFor(() => Promise.resolve());
    expect([...desktop.told, ...f.told]).toEqual([]);
  });
});
