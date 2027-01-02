import { DurableObject } from "cloudflare:workers";
import { createSetupCore } from "./core";
import { checkSetup } from "./alarm";
import { setupAlarmServices } from "../composition";
import type { ServerSetupReport, ServerSetupState } from "@shared/types/remote-access/serverSetup.types";
import type { WorkerBindings } from "../types/env.types";
import type { NewSetup, SetupCore, SetupHandle, SetupRecord } from "../types/serverSetup.types";

const RECORD = "setup";

/** One object per setup, so two servers using the same code at once are answered one after the other. */
export class ServerSetupObject extends DurableObject<WorkerBindings> implements SetupHandle {
  private readonly core: SetupCore;

  constructor(ctx: DurableObjectState, env: WorkerBindings) {
    super(ctx, env);
    const { kv } = ctx.storage;
    this.core = createSetupCore({
      storage: { read: () => kv.get<SetupRecord>(RECORD) ?? null, write: (record) => kv.put(RECORD, record) },
      clock: { now: () => new Date() }
    });
  }

  async start(setup: NewSetup): ReturnType<SetupHandle["start"]> {
    const started = this.core.start(setup);
    await this.ctx.storage.setAlarm(started.expiresAt);
    return started;
  }
  async view(ownerId: string): Promise<ServerSetupState | null> { return this.core.view(ownerId); }
  async cancel(ownerId: string): ReturnType<SetupHandle["cancel"]> { return this.core.cancel(ownerId); }
  async claim(codeHash: string, server: Parameters<SetupHandle["claim"]>[1]): ReturnType<SetupHandle["claim"]> {
    const claimed = this.core.claim(codeHash, server);
    const check = this.core.check();
    if (claimed && check.kind === "wait") await this.ctx.storage.setAlarm(check.until);
    return claimed;
  }
  async isClaimedBy(installationId: string): Promise<boolean> { return this.core.isClaimedBy(installationId); }
  async report(codeHash: string, report: ServerSetupReport): ReturnType<SetupHandle["report"]> { return this.core.report(codeHash, report); }

  override async alarm(): Promise<void> {
    const next = await checkSetup({ core: this.core, ...setupAlarmServices(this.env) });
    if (next === null) await this.ctx.storage.deleteAll();
    else await this.ctx.storage.setAlarm(next);
  }
}
