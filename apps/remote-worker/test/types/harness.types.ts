import type { ProvisioningService } from "../../src/types/provisioning.types";
import type { FakeClerkMetadata } from "../fakes/fakeClerkMetadata";
import type { FakeExpoPushClient } from "../fakes/fakeExpoPushClient";
import type { FakeRateLimiter } from "../fakes/harness";
import type { FakeSetups } from "../fakes/fakeSetups";
import type { FakeTunnelProvider } from "../fakes/fakeTunnelProvider";

export interface Harness {
  readonly clerk: FakeClerkMetadata;
  readonly tunnels: FakeTunnelProvider;
  readonly limiter: FakeRateLimiter;
  readonly expo: FakeExpoPushClient;
  readonly service: ProvisioningService;
  readonly setups: FakeSetups;
  readonly handle: (request: Request) => Promise<Response>;
  /** Who has Nora Plus, and whether asking fails. */
  readonly billing: { failing: boolean; readonly plus: Set<string> };
  /** Moves the fake clock forward so registrations get distinct timestamps. */
  readonly tick: (ms?: number) => void;
}
