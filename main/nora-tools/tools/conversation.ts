import { formatAskBotReply, formatAskBotWorking } from "@shared/nora-tools/askBot";
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { chatActivitySchema } from "@shared/nora-tools/chatActivity";
import { NORA_TOOLS } from "@shared/nora-tools/catalog";
import { BOT_MEMORY_TEXT_MAX } from "@shared/bots/contracts";
import type { NoraToolContext, NoraToolDeps } from "@main/types/nora-tools/noraTools.types";
import { runTool, toolText } from "./result";
import { noteLine } from "@main/bots/memory/format";

export function registerAskBotTool(server: McpServer, context: NoraToolContext, deps: NoraToolDeps, requestSignal: AbortSignal): void {
  server.registerTool("ask_bot", { ...NORA_TOOLS.ask_bot,
    inputSchema: {
      bot: z.string().trim().min(1).max(100).describe("The bot's id or name from list_bots"),
      message: z.string().trim().min(1).max(20_000).describe("What you want from the bot, with any context it needs; it cannot see this thread"),
      wait: z.enum(["notify", "reply"]).optional()
        .describe("notify (default): return at once; Nora posts the bot's answer into this thread when it finishes. "
          + "reply: wait here for the bot's answer (use when you need it before continuing)")
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
  }, (input, extra) => runTool(async () => {
    const result = await deps.asks.ask(input.bot, input.message, input.wait ?? "notify", context, AbortSignal.any([extra.signal, requestSignal]));
    return result.status === "working" ? formatAskBotWorking(result.botName, result.conversationId, result.reason)
      : formatAskBotReply(result.botName, result.conversationId, result.reply);
  }));
}

export function registerMemoryTools(server: McpServer, context: NoraToolContext, deps: NoraToolDeps): void {
  server.registerTool("remember", { ...NORA_TOOLS.remember,
    inputSchema: {
      text: z.string().trim().min(1).max(BOT_MEMORY_TEXT_MAX).optional()
        .describe("One self-contained note (required for a new note; optional with memory_id when only changing scope)"),
      scope: z.enum(["workspace", "bot"]).optional()
        .describe("workspace (default for new notes) applies only in this workspace; bot applies in every workspace (use only for user-wide preferences or cross-project facts). "
          + "With memory_id, omit to keep the note's current scope or pass a scope to move it."),
      memory_id: z.string().trim().min(1).max(512).optional().describe("The id of a note you saved, to replace its text and/or move its scope")
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
  }, (input) => runTool(() => {
    const { note, updated } = input.memory_id
      ? deps.memory.remember({ kind: "update", memoryId: input.memory_id, ...(input.text ? { text: input.text } : {}), ...(input.scope ? { scope: input.scope } : {}) }, context)
      : (() => {
        if (!input.text) throw new Error("Provide text for a new note.");
        return deps.memory.remember({ kind: "add", text: input.text, scope: input.scope ?? "workspace" }, context);
      })();
    return `${updated ? "Updated" : "Saved"} note ${note.id} for ${note.workspaceId ? "this workspace" : "every workspace"}. The user can see and edit your notes in your info panel in Bots.`;
  }));
  server.registerTool("recall", { ...NORA_TOOLS.recall,
    inputSchema: { query: z.string().trim().max(200).describe("Words to look for; empty lists your newest notes") },
    annotations: { readOnlyHint: true, openWorldHint: false }
  }, (input) => runTool(async () => {
    const notes = deps.memory.recall(input.query, context);
    const markdownHits = deps.memory.recallMarkdown ? await deps.memory.recallMarkdown(input.query, context) : [];
    const parts: string[] = [];
    if (notes.length) parts.push(notes.map(noteLine).join("\n"));
    if (markdownHits.length) {
      parts.push(`From your Markdown memory files:\n${markdownHits.map((hit) => `- [${hit.source}] ${hit.text}`).join("\n")}`);
    }
    return parts.length ? parts.join("\n\n") : "No matching notes.";
  }));
  server.registerTool("forget", { ...NORA_TOOLS.forget,
    inputSchema: { memory_id: z.string().trim().min(1).max(512).describe("The id of a note, from recall or your saved notes") },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false }
  }, (input) => runTool(() => `Forgot: ${deps.memory.forget(input.memory_id, context).text}`));
}

export function registerChatInteractions(server: McpServer, { askUser }: NoraToolContext, requestSignal: AbortSignal): void {
  // The completed call itself carries the status on the work thread's live timeline.
  server.registerTool("report_activity", { ...NORA_TOOLS.report_activity,
    inputSchema: { activity: chatActivitySchema },
    annotations: { readOnlyHint: true, openWorldHint: false }
  }, ({ activity }) => toolText(activity));
  if (!askUser) return;
  server.registerTool("ask_user", { ...NORA_TOOLS.ask_user,
    inputSchema: {
      question: z.string().trim().min(1).max(2000).describe("One clear question for the user"),
      options: z.array(z.string().trim().min(1).max(500)).min(2).max(12)
        .refine((options) => new Set(options).size === options.length, "Give each option a distinct label"),
      multiple: z.boolean().optional().describe("Allow more than one selection (default false)")
    },
    annotations: { readOnlyHint: true, openWorldHint: false }
  }, (input, extra) => runTool(async () => {
    const answers = await askUser({ id: "choice", text: input.question, options: input.options, multiple: input.multiple ?? false },
      AbortSignal.any([extra.signal, requestSignal]));
    if (!answers) throw new Error("The question expired or was cancelled. No answer was received.");
    return JSON.stringify({ answers });
  }));
}

export function registerChatTools(server: McpServer, context: NoraToolContext, deps: NoraToolDeps): void {
  server.registerTool("chat_history", { ...NORA_TOOLS.chat_history,
    inputSchema: {
      skip: z.number().int().min(0).max(2000).optional().describe("How many of the newest messages to skip, to page further back (default 0)"),
      limit: z.number().int().min(1).max(50).optional().describe("Most messages to return (default 20)")
    },
    annotations: { readOnlyHint: true, openWorldHint: false }
  }, (input) => runTool(() => {
    const history = deps.chats.history(input.skip ?? 0, input.limit ?? 20, context);
    if (!history.messages.length) return `${history.title} has no earlier messages.`;
    return [`Chat: ${history.title}${history.more ? " (older messages exist; raise skip to read them)" : ""}`,
      ...history.messages.map((message) => `\n[${message.author} · ${message.createdAt}]\n${message.text}`)].join("\n");
  }));
}
