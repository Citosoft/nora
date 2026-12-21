import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { z } from "zod";
import { isNodeError } from "@main/nodeErrors";
import { focusBucketSchema } from "@shared/focus/home";
import type { HomeFocusCommand, ReviewPause, TriageLimits } from "@shared/types/focus/home.types";
import type { FocusLedger, TriageDeps } from "@main/types/focus/home.types";

const hour = 3600000;
const day = 24 * hour;
export const taskSchema = z.object({
  title: z.string().trim().min(1).max(120),
  summary: z.string().trim().min(1).max(200)
}).strict();
export const decisionSchema = z.object({
  key: z.string(),
  at: z.number(),
  previewOnly: z.boolean(),
  tasks: z.array(taskSchema.extend({
    order: z.number().int().nonnegative().default(0),
    bucket: focusBucketSchema.default("action"),
    workspaceId: z.string().min(1).max(512).optional()
  }))
});
const mutedRuleSchema = z.object({
  id: z.string(),
  pattern: z.string().max(160),
  at: z.number()
});
export const ledgerSchema = z.object({
  attempts: z.array(z.number()),
  decisions: z.array(decisionSchema),
  done: z.record(z.string(), z.number()).default({}),
  snoozed: z.record(z.string(), z.number()).default({}),
  muted: z.array(mutedRuleSchema).max(20).default([]),
  brief: z.object({ text: z.string().max(280), at: z.number() }).optional()
});

function emptyLedger(): FocusLedger {
  return { attempts: [], decisions: [], done: {}, snoozed: {}, muted: [] };
}

/** Both constraints must clear, including when the user lowers the cap below recent usage. */
export function reviewPause(ledger: FocusLedger, limits: TriageLimits, now: number): ReviewPause | null {
  const recent = [...ledger.attempts].sort((a, b) => b - a);
  if (!recent.length) return null;
  const intervalEnd = recent[0] + limits.intervalMinutes * 60_000;
  const dailyEnd = recent.length >= limits.dailyReviews ? recent[limits.dailyReviews - 1] + day : 0;
  const nextReviewAt = Math.max(intervalEnd, dailyEnd);
  return nextReviewAt > now ? { reason: dailyEnd >= intervalEnd ? "daily" : "interval", nextReviewAt } : null;
}

export function isItemHidden(ledger: FocusLedger, key: string, now: number): boolean {
  if (key in ledger.done) return true;
  const until = ledger.snoozed[key];
  return typeof until === "number" && until > now;
}

export function applyLedgerCommand(ledger: FocusLedger, cmd: HomeFocusCommand, now: number): FocusLedger {
  switch (cmd.kind) {
    case "done": {
      const snoozed = { ...ledger.snoozed };
      delete snoozed[cmd.key];
      return { ...ledger, done: { ...ledger.done, [cmd.key]: now }, snoozed };
    }
    case "snooze":
      return { ...ledger, snoozed: { ...ledger.snoozed, [cmd.key]: cmd.until } };
    case "mute": {
      const normalized = cmd.pattern.trim().slice(0, 160);
      const exists = ledger.muted.some((rule) => rule.pattern.toLowerCase() === normalized.toLowerCase());
      const muted = exists
        ? ledger.muted
        : [...ledger.muted.slice(-19), { id: randomUUID(), pattern: normalized, at: now }];
      const snoozed = { ...ledger.snoozed };
      delete snoozed[cmd.key];
      return { ...ledger, done: { ...ledger.done, [cmd.key]: now }, snoozed, muted };
    }
    case "restore-hidden":
      return { ...ledger, done: {}, snoozed: {} };
    case "clear-mutes":
      return { ...ledger, muted: [] };
  }
}

export async function readLedger({ file, codec }: TriageDeps, now: number): Promise<FocusLedger> {
  try {
    const raw = await readFile(file, "utf8");
    const saved = ledgerSchema.parse(JSON.parse(codec.decrypt(raw)));
    const done = Object.fromEntries(Object.entries(saved.done).filter(([, at]) => now - at < 30 * day));
    const snoozed = Object.fromEntries(Object.entries(saved.snoozed).filter(([, until]) => until > now));
    const brief = saved.brief && now - saved.brief.at < 12 * hour ? saved.brief : undefined;
    return {
      attempts: saved.attempts.filter((time) => now - time < day),
      decisions: saved.decisions.filter((entry) => now - entry.at < 14 * day),
      done,
      snoozed,
      muted: saved.muted,
      ...(brief && { brief })
    };
  } catch (error) {
    if (isNodeError(error) && error.code === "ENOENT") return emptyLedger();
    // Never reset the usage limit because its file was unreadable.
    throw error;
  }
}

/** Store only hashed identities, decisions (including empty ones) and the rolling usage window. */
export async function saveLedger({ file, codec }: TriageDeps, ledger: FocusLedger) {
  await mkdir(dirname(file), { recursive: true });
  const temp = file + "." + randomUUID();
  try {
    await writeFile(temp, codec.encrypt(JSON.stringify(ledger)), { mode: 0o600, flag: "wx" });
    await rename(temp, file);
  } finally {
    await rm(temp, { force: true });
  }
}
