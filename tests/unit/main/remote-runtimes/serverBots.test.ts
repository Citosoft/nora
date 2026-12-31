import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import type { BotAllowance } from "@main/types/remote-access/botAllowance.types";
import { bot } from "../../shared/bots/fixtures";
import { connectedDesktop, remoteComputer, until } from "./remoteFixture";

const STUDIO = "studio-computer-01";
const SERVER = "server-computer-01";

/** A desktop connected to another desktop and to a server that notes what it is told. */
async function setup(t: TestContext) {
  const [studio, server] = await Promise.all([remoteComputer(t, STUDIO, "Studio"), remoteComputer(t, SERVER, "Server")]);
  const told: (string | null)[] = [];
  const allowance: BotAllowance = { set: (value) => { told.push(value); }, paused: () => null };
  await server.stop();
  server.entry.environment = "server";
  server.options.botAllowance = allowance;
  await server.restart();
  const desktop = connectedDesktop(t, [studio, server]);
  const connected = () => until(() => desktop.service.view().runtimes.length === 2 && desktop.service.view().runtimes.every(({ connection }) => connection.status === "online"), "both connections");
  return { server, desktop, told, connected };
}

test("the trial starts with the first bot on a server, and subscribing lifts the limit", { timeout: 20_000 }, async (t) => {
  const { server, desktop, told, connected } = await setup(t);
  desktop.setPlan({ serverBots: { kind: "trial-available", days: 14 } });
  desktop.service.start();
  await connected();
  await until(() => told.length > 0, "the server to be told");
  assert.equal(desktop.trialsStarted(), 0, "a server without bots does not use up the trial");

  server.boot.personalization.bots = { global: [bot("ada")], workspaces: {} };
  await desktop.service.refresh();
  await until(() => told.at(-1) === desktop.trialEndsAt, "the end date to reach the server");
  assert.equal(desktop.trialsStarted(), 1);
  assert.deepEqual(desktop.service.view().plan?.serverBots, { kind: "trial", endsAt: desktop.trialEndsAt });

  desktop.setPlan({ plan: "plus", serverBots: { kind: "unlimited" } });
  await desktop.service.refresh();
  await until(() => told.at(-1) === null, "the limit to be lifted");
  assert.equal(desktop.trialsStarted(), 1);
});

test("a server that was away is told when it comes back", { timeout: 20_000 }, async (t) => {
  const { server, desktop, told, connected } = await setup(t);
  desktop.setPlan({ serverBots: { kind: "trial", endsAt: desktop.trialEndsAt } });
  desktop.service.start();
  await connected();
  await until(() => told.length > 0, "the server to be told");
  await server.stop();
  await until(() => desktop.service.view().runtimes.some(({ runtimeId, connection }) => runtimeId === SERVER && connection.status !== "online"), "the server to go away");
  const before = told.length;
  await server.restart();
  await connected();
  await until(() => told.length > before, "the server to be told again");
  assert.equal(told.at(-1), desktop.trialEndsAt);
});
