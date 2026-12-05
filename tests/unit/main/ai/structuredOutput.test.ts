import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { DEFAULT_APP_SETTINGS } from "@shared/appTypes";
import type { TextGenerationRequest, TextGenerators } from "@main/types/ai/textGeneration.types";
import {
  extractJsonObject,
  parseStructuredOutput,
  parseStructuredText,
  StructuredOutputError,
  toStructuredOutputJsonSchema
} from "@main/ai/structuredOutput";
import { generateMemoryReviewStructured, generateSimpleStructured } from "@main/ai/simpleTextGeneration";
import { createDirectRouter, directRouteSchema } from "@main/bots/direct/router";
import { memoryReviewRequest } from "@main/bots/memory/review/prompt";

test("toStructuredOutputJsonSchema normalizes object schemas for strict structured-output runtimes", () => {
  const schema = z.object({
    name: z.string().min(1),
    note: z.string().optional(),
    action: z.discriminatedUnion("type", [
      z.object({ type: z.literal("keep") }),
      z.object({ type: z.literal("drop"), reason: z.string() })
    ])
  });

  const jsonSchema = toStructuredOutputJsonSchema(schema);
  assert.equal("$schema" in jsonSchema, false);
  assert.equal(jsonSchema.type, "object");
  assert.equal(jsonSchema.additionalProperties, false);
  assert.deepEqual(jsonSchema.required, ["name", "note", "action"]);

  const properties = jsonSchema.properties as Record<string, Record<string, unknown>>;
  assert.deepEqual(properties.note, { anyOf: [{ type: "string" }, { type: "null" }] });
  assert.ok(Array.isArray(properties.action.anyOf), "oneOf is normalized to anyOf");
  assert.equal("oneOf" in properties.action, false);
  const branches = properties.action.anyOf as Record<string, unknown>[];
  assert.equal(branches[0].additionalProperties, false);
  assert.equal(branches[1].additionalProperties, false);
});

test("toStructuredOutputJsonSchema handles transformed directRouteSchema and rejects non-object roots", () => {
  const routeSchema = toStructuredOutputJsonSchema(directRouteSchema);
  assert.equal(routeSchema.type, "object");
  assert.equal(routeSchema.additionalProperties, false);
  assert.deepEqual(routeSchema.required, ["continue", "new", "title", "done"]);

  assert.throws(() => toStructuredOutputJsonSchema(z.string()), /object root/);
  assert.throws(() => toStructuredOutputJsonSchema(z.union([z.object({ a: z.string() }), z.object({ b: z.string() })])), /object root/);
});

test("parseStructuredOutput prefers native structuredOutput, falls back to text extraction, and always validates with Zod", () => {
  const schema = z.object({ count: z.number().int().positive() });

  assert.deepEqual(parseStructuredOutput({ text: "ignored prose", structuredOutput: { count: 3 } }, schema), { count: 3 });
  assert.throws(() => parseStructuredOutput({ text: '{"count":3}', structuredOutput: { count: -1 } }, schema), /failed validation/);

  assert.deepEqual(parseStructuredText('Sure:\n```json\n{"count": 7}\n```', schema), { count: 7 });
  assert.throws(() => extractJsonObject("no json here"), /no JSON object/);
});

test("generateSimpleStructured uses native outputSchema on runtimes and prompt-and-parse fallback on cloud/local", async () => {
  const seen: TextGenerationRequest[] = [];
  const sources: TextGenerators = {
    cloud: async (_settings, req) => {
      seen.push(req);
      return { text: '```json\n{"answer":"from-cloud"}\n```', provider: "openai", model: "gpt-4o-mini", usage: { inputTokens: 20, outputTokens: 5 } };
    },
    local: async (_model, req) => {
      seen.push(req);
      return '{"answer":"from-local"}';
    },
    runtime: async (_provider, req, model) => {
      seen.push(req);
      return { text: "", structuredOutput: { answer: "from-runtime" }, model, usage: { inputTokens: 15, outputTokens: 3 } };
    }
  };
  const schema = z.object({ answer: z.string().min(1) });
  const baseRequest = { system: "Return JSON", user: "Say hi", schema };

  const claude = await generateSimpleStructured({ ...DEFAULT_APP_SETTINGS.ai, simpleTaskProvider: "claude" }, baseRequest, sources);
  assert.deepEqual(claude.data, { answer: "from-runtime" });
  assert.equal(claude.provider, "claude");
  assert.equal(seen[0].outputSchema?.type, "object");

  const cloud = await generateSimpleStructured({ ...DEFAULT_APP_SETTINGS.ai, simpleTaskProvider: "cloud" }, baseRequest, sources);
  assert.deepEqual(cloud.data, { answer: "from-cloud" });
  assert.equal(cloud.provider, "openai");

  const local = await generateSimpleStructured({ ...DEFAULT_APP_SETTINGS.ai, simpleTaskProvider: "local" }, baseRequest, sources);
  assert.deepEqual(local.data, { answer: "from-local" });
  assert.equal(local.provider, "local");
});

test("generateMemoryReviewStructured preserves usage metadata in StructuredOutputError on invalid output", async () => {
  const sources: TextGenerators = {
    cloud: async () => ({ text: "No changes needed.", provider: "openai", model: "gpt-4o-mini", usage: { inputTokens: 400, outputTokens: 12 } }),
    local: async () => "nope",
    runtime: async () => ({ text: "not json", model: "haiku", usage: { inputTokens: 500, outputTokens: 10 } })
  };
  const reviewReq = memoryReviewRequest({
    owner: { name: "Nora", role: "Assistant" },
    notes: [],
    messages: [{ role: "user", text: "Remember I use vim", createdAt: "2026-11-13T00:00:01.000Z" }]
  });
  assert.equal(reviewReq.jsonSchema?.type, "object");

  await assert.rejects(
    generateMemoryReviewStructured(
      { ...DEFAULT_APP_SETTINGS.ai, memoryReview: { provider: "claude", runtimeModel: "haiku" } },
      reviewReq,
      sources
    ),
    (error: unknown) => {
      assert.ok(error instanceof StructuredOutputError);
      assert.equal(error.provider, "claude");
      assert.equal(error.model, "haiku");
      assert.deepEqual(error.usage, { inputTokens: 500, outputTokens: 10 });
      assert.match(error.message, /no JSON object/);
      return true;
    }
  );
});

test("createDirectRouter returns validated routes from structured output and null on invalid structured responses", async () => {
  const seen: TextGenerationRequest[] = [];
  const runtimeSources = (structuredOutput: unknown): TextGenerators => ({
    cloud: async () => { throw new Error("unexpected cloud"); },
    local: async () => { throw new Error("unexpected local"); },
    runtime: async (_provider, req, model) => {
      seen.push(req);
      return { text: "", structuredOutput, model, usage: null };
    }
  });
  const settings = () => ({ ...DEFAULT_APP_SETTINGS.ai, simpleTaskProvider: "claude" as const });
  const input = {
    message: "Fix the footer",
    bot: { name: "Ada", role: "Engineer" },
    recent: "",
    threads: [{ id: "t1", title: "Header", workspaceId: "site", workspaceName: "Site", updatedAt: "2026-11-13" }],
    workspaces: [{ id: "site", name: "Site" }],
    defaultWorkspaceId: "site",
    signal: new AbortController().signal
  };

  const valid = createDirectRouter(settings, runtimeSources({ continue: "t1", new: null, title: null, done: null }));
  assert.deepEqual(await valid(input), { kind: "continue", threadId: "t1" });
  assert.equal(seen[0].outputSchema?.type, "object");

  const invalid = createDirectRouter(settings, runtimeSources({ continue: null, new: null, title: null, done: null }));
  assert.equal(await invalid(input), null);
});
