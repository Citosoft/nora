import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createBotHomeStore } from "@main/bots/home/store";
import { snapshotBot } from "@shared/bots/snapshot";
import type { NoraRoutineStore } from "@main/types/nora-tools/operations.types";
import type { Routine, RoutineInput } from "@shared/types/bots/routines.types";
import { bot } from "../../shared/bots/fixtures";
import { conversation, noraFixture } from "./fixture";

test("bot home tools let a bot read/write its own files, sync SOUL.md, load skills, append daily logs and recall markdown memory", async (t) => {
  const noraRoot = mkdtempSync(join(tmpdir(), "nora-bot-tools-"));
  t.after(() => rmSync(noraRoot, { recursive: true, force: true }));
  const botHome = createBotHomeStore({ noraRoot, now: () => new Date("2026-12-03T16:00:00.000Z") });
  await botHome.saveSkill("ada", "review", "---\nname: PR Review\ndescription: Thorough code review.\n---\nCheck edge cases first.", null);
  await botHome.writeFile("ada", "BOOTSTRAP.md", "Interview the user.", null);

  const f = noraFixture({ botHome });
  const botContext = { conversation: conversation("bot-thread", { bot: snapshotBot(bot("ada")) }), audience: "bot" as const };
  assert.ok(f.deps.botHome);

  assert.match(await f.deps.botHome.readFile("BOOTSTRAP.md", botContext), /Interview the user/);
  await f.deps.botHome.writeFile({ file: "SOUL.md", content: "# Ada\nSharp and direct." }, botContext);
  assert.equal(f.saved.at(-1)?.instructions, "# Ada\nSharp and direct.");
  assert.match(await f.deps.botHome.writeFile({ file: "BOOTSTRAP.md", delete: true }, botContext), /Removed BOOTSTRAP\.md/);
  assert.match(await f.deps.botHome.readSkill("review", botContext), /Check edge cases first\./);
  await f.deps.botHome.appendDailyLog({ entry: "Shipped bot home implementation." }, botContext);

  assert.ok(f.deps.memory.recallMarkdown);
  const hits = await f.deps.memory.recallMarkdown("bot home", botContext);
  assert.ok(hits.some((hit) => hit.source === "memory/2026-12-03.md" && hit.text.includes("Shipped bot home")));
});

test("bot routine self-management lets a bot manage its own routines but blocks other bots and respects canManageRoutines", () => {
  const rows: Routine[] = [];
  let seq = 0;
  const store: NoraRoutineStore = {
    list: (botId) => ({ routines: rows.filter((entry) => entry.botId === botId), runs: [] }),
    create(input: RoutineInput) {
      const created: Routine = {
        ...input,
        id: `r${++seq}`,
        nextRunAt: input.active ? "2026-12-04T09:00:00.000Z" : null,
        threadId: null,
        createdAt: "2026-12-03T00:00:00.000Z",
        updatedAt: "2026-12-03T00:00:00.000Z"
      };
      rows.push(created);
      return created;
    },
    update(id, input) {
      const idx = rows.findIndex((entry) => entry.id === id);
      if (idx < 0) throw new Error("missing");
      rows[idx] = { ...rows[idx], ...input, id };
      return rows[idx];
    },
    remove(id) {
      const idx = rows.findIndex((entry) => entry.id === id);
      if (idx >= 0) rows.splice(idx, 1);
    }
  };
  const f = noraFixture({ routines: store });
  const adaCtx = { conversation: conversation("bot-ada", { bot: snapshotBot(bot("ada")) }), audience: "bot" as const };

  const created = f.deps.routines.create({
    name: "Heartbeat",
    instruction: "Check blockers.",
    schedule: { kind: "hourly", minute: 0 },
    quietWhenOk: true,
    useHeartbeatFile: true
  }, adaCtx);
  assert.equal(created.botId, "ada");
  assert.equal(created.quietWhenOk, true);
  assert.equal(created.useHeartbeatFile, true);

  assert.throws(() => f.deps.routines.create({
    botId: "rex",
    name: "Not mine",
    instruction: "Nope",
    schedule: { kind: "daily", time: "09:00" }
  }, adaCtx), /only view or manage its own routines/);

  const restrictedAda = snapshotBot(bot("ada", { kind: "global" }, { capabilities: { canManageRoutines: false } }));
  const restrictedCtx = { conversation: conversation("bot-restricted", { bot: restrictedAda }), audience: "bot" as const };
  assert.throws(() => f.deps.routines.create({
    name: "Blocked",
    instruction: "Nope",
    schedule: { kind: "daily", time: "09:00" }
  }, restrictedCtx), /not configured to manage its own routines/);
});
