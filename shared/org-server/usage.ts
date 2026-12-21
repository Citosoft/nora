import { z } from "zod";
import { botAvatarSchema } from "@shared/bots/contracts";
import { ORG_LIMITS } from "./constants";
import { usageMemberViewSchema } from "./policies";
import { noraUserIdSchema } from "./serverTokens";

/**
 * Org AI usage records: one per finished agent turn, sent by each member's desktop to their active org. A record
 * describes what ran (origin, provider, model, tokens, provider-reported cost, tool names and outcomes) plus a
 * category and one-line summary worked out on the member's machine. Prompts, outputs, file contents and tool
 * arguments are never part of it.
 */
export const USAGE_CATEGORIES = ["writing", "research", "data", "communication", "coding", "automation", "other"] as const;
export const usageCategorySchema = z.enum(USAGE_CATEGORIES);

export const USAGE_TOOL_CATEGORIES = ["command", "integration", "search", "file", "image", "agent", "wait", "other"] as const;
export const usageToolCategorySchema = z.enum(USAGE_TOOL_CATEGORIES);

export const usageRecordIdSchema = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/);
const shortText = (max: number) => z.string().trim().min(1).max(max);
const tokens = z.number().int().nonnegative().max(1_000_000_000);

export const usageToolSchema = z.object({
  /** `server.tool` for connector tools, the runtime's own name otherwise. */
  name: shortText(ORG_LIMITS.usageToolNameMaxLength),
  category: usageToolCategorySchema,
  calls: z.number().int().positive().max(10_000),
  failed: z.number().int().nonnegative().max(10_000)
}).strict().refine((tool) => tool.failed <= tool.calls, { message: "failed cannot exceed calls" });

export const usageRecordSchema = z.object({
  /** Chosen by the desktop and stable per turn, so a retried upload is recognised as a duplicate. */
  id: usageRecordIdSchema,
  startedAt: z.string().datetime(),
  finishedAt: z.string().datetime(),
  outcome: z.enum(["completed", "failed", "interrupted"]),
  /** What kind of thread ran: thread, bot, workflow, routine, app, worker, task and so on. */
  origin: shortText(40),
  /** The bot's name when a bot ran the turn. */
  botName: shortText(120).nullable(),
  /** The bot's avatar settings (a seed and style choices), so teammates see the bot as its owner does. */
  botAvatar: botAvatarSchema.nullable(),
  provider: shortText(60),
  model: shortText(120).nullable(),
  usage: z.object({ inputTokens: tokens, outputTokens: tokens, cachedInputTokens: tokens.optional() }).strict().nullable(),
  cost: z.object({ amount: z.number().nonnegative().finite().max(1_000_000), currency: z.string().regex(/^[A-Z]{3}$/) }).strict().nullable(),
  tools: z.array(usageToolSchema).max(ORG_LIMITS.usageToolsPerRecord),
  category: usageCategorySchema,
  /** One line about the work, such as its thread title; never message or file content. */
  summary: shortText(ORG_LIMITS.usageSummaryMaxLength).nullable()
}).strict().refine((record) => Date.parse(record.finishedAt) >= Date.parse(record.startedAt), { message: "finishedAt is before startedAt" });

export const ingestUsageRequestSchema = z.object({
  records: z.array(usageRecordSchema).min(1).max(ORG_LIMITS.usageBatchMaxSize)
}).strict();

export const ingestUsageResponseSchema = z.object({
  accepted: z.number().int().nonnegative(),
  /** Records already stored from an earlier upload. */
  duplicates: z.number().int().nonnegative(),
  /** Records outside the retention window or too far in the future. */
  rejected: z.number().int().nonnegative()
}).strict();

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const usageSummaryQuerySchema = z.object({
  /** Inclusive UTC days. */
  from: day,
  to: day
}).strict().refine((query) => query.from <= query.to, { message: "from is after to" });

const runCounts = { runs: z.number().int().nonnegative(), failedRuns: z.number().int().nonnegative() };
const tokenTotals = { inputTokens: z.number().int().nonnegative(), outputTokens: z.number().int().nonnegative() };
const costTotalSchema = z.object({ currency: z.string().regex(/^[A-Z]{3}$/), amount: z.number().nonnegative() }).strict();

export const usageSummarySchema = z.object({
  from: day,
  to: day,
  /** `org` when the caller may see everyone's usage, `self` when the summary covers only their own. */
  scope: z.enum(["org", "self"]),
  /** The org's choice; when `anonymous`, an org-scope summary leaves `byMember` empty. */
  memberView: usageMemberViewSchema,
  totals: z.object({
    ...runCounts,
    ...tokenTotals,
    durationMs: z.number().int().nonnegative(),
    costs: z.array(costTotalSchema),
    activeMembers: z.number().int().nonnegative()
  }).strict(),
  byDay: z.array(z.object({ day, ...runCounts, activeMembers: z.number().int().nonnegative() }).strict()),
  byMember: z.array(z.object({ userId: noraUserIdSchema, name: z.string().nullable(), ...runCounts, durationMs: z.number().int().nonnegative(),
    costs: z.array(costTotalSchema) }).strict()),
  byCategory: z.array(z.object({ category: usageCategorySchema, ...runCounts }).strict()),
  byModel: z.array(z.object({ provider: z.string(), model: z.string().nullable(), ...runCounts, ...tokenTotals }).strict()),
  byOrigin: z.array(z.object({ origin: z.string(), botName: z.string().nullable(), botAvatar: botAvatarSchema.nullable(), ...runCounts }).strict()),
  byTool: z.array(z.object({ name: z.string(), category: usageToolCategorySchema, calls: z.number().int().nonnegative(),
    failed: z.number().int().nonnegative() }).strict())
}).strict();
