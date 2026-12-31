import { NORA_PROVIDER_KIND } from "@shared/providers/providerKinds";
import { DIRECT_BINDING } from "@shared/bots/chats";
import { HEARTBEAT_OK_TOKEN, isHeartbeatOkReply } from "@shared/bots/heartbeat";
import { isBotIntroPrompt, stripBotIntroMarker } from "@shared/bots/intro";
import { askBotThread, authorOf } from "@main/bots/conversations/runner";
import { chatBotFor } from "@shared/bots/noraChat";
import { directBindingChange, directWorker } from "./worker";
import { reconcileChatRun, startChatRun } from "@main/bots/chats/chatRun";
import { directPrompt } from "./prompt";
import { resolveDirectRoute } from "./routing";
import { directPlacement, openDirectThreads } from "./workspaces";
import { directRouterRecent } from "./router";
import type { ProviderCatalogResult } from "@shared/types/provider/catalog.types";
import type { EmitProviderUpdate, ExecutionProvider, ProviderExecution } from "@main/types/execution/provider.types";
import type { DirectCoordinatorOptions } from "@main/types/bots/chats.types";
import { messageLabel, pickMessageAttachments } from "@shared/conversations/messageAttachments";

const REPLY_TIMEOUT_MS = 15 * 60_000;

/**
 * Runs a bot's direct chat. Each user message becomes one run here: it continues the open task it belongs to or starts a new
 * work thread (in any workspace the bot is available in), waits for the bot there and posts its reply into the chat.
 */
export class DirectCoordinator implements ExecutionProvider {
  readonly kind = NORA_PROVIDER_KIND;
  readonly instanceId = DIRECT_BINDING.instanceId;
  readonly capabilities = { resume: true, interrupt: true, steering: false, approvals: false, questions: false, reasoning: false,
    attachments: false, turnChanges: false, subagentDetails: false };
  private readonly active = new Map<string, AbortController>();
  constructor(private readonly options: DirectCoordinatorOptions) {}

  async catalog(): Promise<ProviderCatalogResult> {
    return { status: "available", catalog: { kind: this.kind, instanceId: this.instanceId, capabilities: this.capabilities, authentication: "present",
      models: [{ id: DIRECT_BINDING.model, name: "Direct chat", description: "The bot answers with its own model.", reasoningEfforts: [], defaultReasoningEffort: null }],
      policies: [{ id: DIRECT_BINDING.permissionPolicy, label: "The bot's own permissions" }] } };
  }

  async start(execution: ProviderExecution, emit: EmitProviderUpdate): Promise<void> {
    const conversation = execution.snapshot.conversation;
    const direct = conversation.direct;
    const chat = startChatRun(execution, emit, this.options.now, "direct");
    if (!direct) { chat.finish("failed", "This thread is not a direct chat."); return; }
    const controller = new AbortController();
    this.active.set(execution.run.id, controller);
    try {
      const pinned = execution.run.workspaceId ?? null;
      const placement = directPlacement(direct, this.options.workspaces(), chatBotFor(this.options.bot), pinned);
      if (!placement) {
        chat.milestone(pinned ? `${direct.name} is not available in the workspace this message is for.` : `${direct.name} is not available in any open workspace.`);
        chat.finish("completed"); return;
      }
      const { workspaces, defaultWorkspaceId } = placement;
      const threads = openDirectThreads(this.options.host.summaries(), conversation, workspaces);
      const page = this.options.host.conversationHistory({ conversationId: conversation.id, scope: "timeline", limit: 200 });
      const items = page.scope === "timeline" ? page.items : [];
      const message = messageLabel(execution.run.instruction, execution.run);
      const isIntro = isBotIntroPrompt(execution.run.instruction);
      const proposal = isIntro ? null : await this.options.route({ message, bot: direct, signal: controller.signal,
        recent: directRouterRecent(items), threads, workspaces, defaultWorkspaceId }).catch(() => null);
      const route = isIntro
        ? { kind: "new" as const, workspaceId: defaultWorkspaceId, title: "Introduction", done: null }
        : resolveDirectRoute({ route: proposal, message, threads, workspaces, defaultWorkspaceId });
      const workspaceId = route.kind === "new" ? route.workspaceId : threads.find((thread) => thread.id === route.threadId)?.workspaceId ?? defaultWorkspaceId;
      const workspace = workspaces.find((entry) => entry.id === workspaceId) ?? workspaces[0];
      const worker = directWorker(this.options, workspace.id, direct.botId);
      if (!worker) { chat.milestone(`${direct.name} is no longer available in ${workspace.name}.`); chat.finish("completed"); return; }
      const bot = worker.profile;
      const defaultAccess = bot.capabilities?.defaultAccess ?? "write";
      const threadId = route.kind === "continue" ? route.threadId
        : await worker.start(conversation, { ...workspace.workspace, access: defaultAccess }, route.title, route.done ? { done: route.done } : {});
      const providerChange = route.kind === "continue" ? await directBindingChange(this.options, bot.id, threadId) : undefined;
      const reply = await askBotThread(this.options, { conversationId: threadId, providerChange, signal: controller.signal, timeoutMs: this.options.replyTimeoutMs ?? REPLY_TIMEOUT_MS,
        instruction: isIntro ? stripBotIntroMarker(execution.run.instruction) : directPrompt(direct, items, threadId, workspace.name, route.kind === "new" ? route.done : null),
        ...(!isIntro && execution.run.instruction ? { chatText: execution.run.instruction } : {}), ...pickMessageAttachments(execution.run),
        onWaiting: () => chat.milestone(`${bot.name} is waiting for you.`) });
      if (reply.needsSignIn && !controller.signal.aborted) {
        chat.finish("failed", `${bot.name} could not reply: ${reply.failure ?? "its provider is signed out"}`, "authentication"); return;
      }
      const quietHeartbeatOk = execution.run.instruction.includes(HEARTBEAT_OK_TOKEN) && isHeartbeatOkReply(reply.text);
      if (reply.text && !quietHeartbeatOk) chat.reply(authorOf({ botId: bot.id, name: bot.name, avatar: bot.avatar }), reply.text, threadId);
      else if (!quietHeartbeatOk && reply.status !== "interrupted") chat.milestone(`${bot.name} could not reply${reply.failure ? `: ${reply.failure}` : reply.status === "timed-out" ? " in time" : ""}.`);
      chat.finish(controller.signal.aborted ? "interrupted" : "completed");
    } catch (error) {
      chat.finish(controller.signal.aborted ? "interrupted" : "failed", error instanceof Error ? error.message : undefined);
    } finally { this.active.delete(execution.run.id); }
  }

  async interrupt({ run }: ProviderExecution): Promise<void> { this.active.get(run.id)?.abort(); }
  /** Direct-chat runs make no requests of their own; the bot asks in its work thread, and the chat shows those requests inline. */
  async respond(): Promise<void> {}
  async reconcile(execution: ProviderExecution, emit: EmitProviderUpdate): Promise<void> {
    if (!this.active.has(execution.run.id)) reconcileChatRun(execution, emit);
  }
  async close(): Promise<void> { for (const controller of this.active.values()) controller.abort(); }
}
