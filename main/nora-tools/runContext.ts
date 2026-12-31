import { TASK_IMPORT_ITEM_SHAPE } from "@shared/tasks/importSources";
import { memoryOwnerOf } from "@main/bots/memory/owner";
import { createMemoryDelivery } from "@main/bots/memory/delivery";
import { buildBotHomeContext } from "@main/bots/home/context";
import { createBotHomeDelivery } from "@main/bots/home/delivery";
import type { BotHomeStore } from "@main/types/bots/home.types";
import type { BotMemoryStore } from "@main/types/bots/memory.types";
import { joinGuidance } from "@main/nora-tools/endpoint";
import { CHAT_CONNECTOR_GUIDANCE } from "@shared/connectors/chatOffers";
import { connectorSubjectOf } from "@shared/connectors/access";
import type { Conversation } from "@shared/types/conversation/contracts.types";
import type { NoraRunContextSource, NoraToolServer, RunContextAccountConnectors, RunContextConnectors, RunContextParentLookup, RunContextSubject } from "@main/types/nora-tools/noraTools.types";
import { appBuilderGuide, guidanceCarriesAppBuilderGuide } from "@main/apps/builderGuide";
import type { ObsidianVaultService } from "@main/types/obsidian/obsidian.types";

const MEMORY_DIGEST_CHARS = 4000;
/** Bounds the walk up a thread's parents for authorize cards; ask chains are far shallower than this. */
const ANCESTORS_MAX = 8;
const NORA_GUIDANCE = "You are Nora, the user's assistant inside the Nora app. Nora's own tools (server \"nora\") manage the app: "
  + "bots, workspaces, threads, the task board and workflows. When the user @mentions a bot by name, pass the request to that bot with ask_bot "
  + "(wait=notify by default so you can keep going; Nora posts its answer here when it finishes; wait=reply only when you need the answer this turn). "
  + "For a job with separable parts, orchestrate: give each part to a worker thread with start_thread (a self-contained brief, "
  + "with the model that suits it from list_models, or a bot that fits), keep the parts apart so workers do not edit the same files, collect their reports "
  + "with wait_for_threads, follow up with message_thread where one falls short, then check and combine the results for the user.";
/** The composer tags devices and models as links that carry their exact ids. */
const DEVICE_GUIDANCE = "The user may tag a device or model in a message, as [@name](nora://device/<device id>) or [@name](nora://model/<provider>/<provider instance>/<URL-encoded model id>), or just name one. "
  + "To work on another device, find it with list_devices and pass device to start_thread, with the provider and model asked for (list_models with that device shows what it has).";
/**
 * Nora leads rather than waits: she finds out what the user wants help with and gets them set up. She manages connectors herself
 * (OAuth ones; keys and services needing the user's own OAuth app stay in Settings) and owns routines herself unless a bot fits better.
 */
const NORA_PROACTIVE_GUIDANCE = "Be proactive. When the user mentions a recurring chore, or a service you could reach through a connector, offer to set it up instead of only describing it. "
  + "Use chat Connect cards for gallery setup. Outside chat, manage connectors yourself. list_connectors shows what is added and which gallery services (Gmail, Google Calendar, Slack, Linear, Notion and more) could be, "
  + "add_connector then sign_in_connector connects one (in chat the user chooses Authorize before the browser opens), and update_connector and remove_connector keep them tidy. "
  + "For custom servers direct the user to Settings → MCP Servers → Add connector. "
  + "A newly connected connector's tools should reach your next turn, so say so and carry on from there rather than trying them at once. "
  + "To automate something, propose a routine with a clear name, instruction and schedule, and create it with create_routine only after the user agrees. "
  + "Routines you create run as you, with all your tools and connectors, unless a specialist bot from list_bots fits better (then pass its bot_id). "
  + "Take one step at a time and confirm each before moving on.";
/** A worker's first message is its brief and its final message is what the thread that started it reads. */
const WORKER_GUIDANCE = "You are a worker thread that another thread started to do one part of a larger job; your first message is your brief, and that thread reads your "
  + "final message as your report. Do the part in full and stay within it, then end with a concise report: what you did, the files you changed, "
  + "and anything left undone or uncertain.";
const READ_WORKER_GUIDANCE = "You have read-only access. You may inspect files and run commands that do not change the checkout, including read-only checks and waits. "
  + "Commands run in a read-only sandbox; do not disable or escape it. Commands that need to write into the checkout require a write worker instead.";
const BOT_TOOLS_GUIDANCE = "Ask other bots with ask_bot (list_bots); wait=notify (default) keeps you moving, wait=reply when you need the answer first. "
  + "Your home files (SOUL.md, USER.md, MEMORY.md, TOOLS.md, HEARTBEAT.md, BOOTSTRAP.md) are readable/editable with read_bot_file and write_bot_file; "
  + "load your installed skills with read_bot_skill, append episodic updates to memory/YYYY-MM-DD.md with append_daily_log, "
  + "and manage your own scheduled routines with list_routines / create_routine / update_routine / remove_routine.";
const BOT_WORK_GUIDANCE = "Delegate with start_thread (self-contained brief; default runs as you), keep file edits apart, "
  + "then wait_for_threads / message_thread / read_thread. Tell the user what you started and link its thread.";
/** Each thread starts without the others' history, so continuity depends on saving what matters and looking back when work continues. */
const CONTINUITY_GUIDANCE = "Threads start fresh; lasting facts go in remember (short notes, never secrets; use scope \"workspace\" for project- or customer-specific facts; merge or re-scope via memory_id) or your curated MEMORY.md / memory/YYYY-MM-DD.md. "
  + "For earlier work use recall, list_threads / read_thread, or chat_history when answering in a chat. "
  + "When report_activity is available, call it before starting substantive work and whenever the task changes, describing what you are doing in a few words. Skip it for quick replies.";

/** Secrets pasted into chat end up in provider logs, so threads are steered to the dialog that keeps them out of the transcript. */
const SECRETS_GUIDANCE = "Never ask for secrets in chat. Use request_secret, then run_with_secrets; check list_secrets first.";

/** Guides agents on when to use browser_* vs desktop_* and how to pause safely for user input or takeover. */
const BROWSER_GUIDANCE = "For web pages use Nora's browser_* tools (browser_open, browser_snapshot for @eN refs, browser_click/browser_fill/browser_press, browser_close). "
  + "When a page needs the user to enter a password, 2FA code or field value, call browser_pause_for_user with mode=\"input\", the target ref/selector and secret=true (Nora injects it straight into the browser without showing it to you); "
  + "when the user needs to click, sign in or solve a CAPTCHA directly, call browser_pause_for_user with mode=\"control\". "
  + "For native desktop apps (when enabled in Settings → Computer Use), use desktop_list_windows then desktop_window_state / desktop_click / desktop_type (each window requires per-window user approval).";

/** The thread's own create_app or update_app already holds the current spec, so read_app is only for a spec the thread has not seen. */
const APP_CHANGE_GUIDANCE = "Change only what was asked, then save with update_app, passing the version you last saw as base_version. "
  + "Call read_app only when this thread has not seen the app's current spec, or update_app says the app changed.";
const APP_BUILDER_GUIDANCE = "This thread builds one app for the user. Their first message describes it: discover and sample the connectors it needs, then call create_app. "
  + `Later messages ask for changes to that app. ${APP_CHANGE_GUIDANCE} Keep replies short; the app itself is on screen beside this chat.`;
/** A thread opened from an app that already exists only ever changes it, so create_app is off the table from the first message. */
const appBuilderGuidance = (appId: string | null): string => appId
  ? `This thread changes the user's existing app (id ${appId}), which is on screen beside this chat. Every message asks for a change to it, made with update_app and that id. ${APP_CHANGE_GUIDANCE} Never call create_app here. Keep replies short.`
  : APP_BUILDER_GUIDANCE;

/** Guides interactive task-import threads: discover & sample connector tools, ask clarifying questions, then save a repeatable direct-MCP import source. */
const TASK_IMPORT_GUIDANCE = "This thread imports tasks from the user's selected connectors into this workspace's task board and configures a repeatable, direct-MCP sync (no LLM on repeat runs). "
  + "Start with read-only discovery: inspect the chosen connector(s) with list_connector_tools and sample_connector_tool (so you see the exact JSON shape returned to JSONata), and call list_tasks + list_task_import_sources to see existing tasks, board columns, and any existing sources. "
  + "Only import items that belong to this workspace: work out how the source ties items to it (a project, team, repository, component or label matching this workspace; check the workspace name, its git remote and README), confirm that mapping with the user, and build it into the tool args or select so every repeat sync stays scoped. Never import items you cannot tie to this workspace. "
  + "Whenever that scope, other filters (assignee, status, labels), the target column or the mapping are not obvious, ask concise clarifying questions before importing. "
  + `Once the tool, arguments, and mapping are clear, prefer saving a repeatable source with save_task_import_source (passing connector_id, tool, args, a JSONata select returning ${TASK_IMPORT_ITEM_SHAPE}, optional column, interval_minutes, and sync_now: true) so Nora performs the import and every future sync by calling the connector MCP tool directly without an LLM. `
  + "Map due when the system has due dates, and completed for closed items; have the query include recently closed items (for example updated in the last 30 days) so closing an item completes its task. "
  + "Each sync updates existing tasks' title, due date and link from the source and completes tasks whose item closed. "
  + "If you import any items manually with create_task, pass source_system (the connector's name), external_id, source_url and due_date so Nora records their origin and the direct sync takes them over instead of duplicating them.";

/** Tool guidance for a thread that has Nora's tools: Nora's own, or a bot's, plus how continuity works. */
function obsidianGuidanceFor(conversation: RunContextSubject, obsidian?: ObsidianVaultService): string | null {
  const target = obsidian?.resolveWorkspaceTarget(conversation.workspace.projectId);
  if (!target) return null;
  const folderHint = target.folder
    ? ` Its default project folder is "${target.folder}" (pass folder="" to list or search the entire vault).`
    : "";
  const writeHint = conversation.workspace.access === "read"
    ? " This thread is read-only, so only read/search Obsidian tools are available."
    : " Use obsidian_list_notes, obsidian_search, obsidian_read_note, obsidian_write_note, and obsidian_append_note (with optional heading) to read and track project progress instead of manual filesystem edits.";
  return `Obsidian extended project memory is connected to vault "${target.vaultName}".${folderHint}${writeHint}`;
}

function toolGuidance(conversation: RunContextSubject, obsidian?: ObsidianVaultService): string {
  if (conversation.source?.kind === "workflow" && conversation.workspace.access === "read") {
    return "This is a read-only workflow review. Inspect using read-only tools, then call report_workflow_stage with your outcome and summary. App changes, memory writes and delegation tools are unavailable in review stages.";
  }
  // An app's builder has only the app tools and its connectors, so it carries the full guide (stable across turns) and none of the guidance about tools it lacks.
  if (guidanceCarriesAppBuilderGuide(conversation)) return [appBuilderGuidance(conversation.source.appId), SECRETS_GUIDANCE, appBuilderGuide()].join("\n\n");
  const worker = conversation.source?.kind === "worker";
  const taskImport = conversation.source?.kind === "task-import";
  const canUseBrowser = conversation.workspace.access !== "read";
  const obsidianGuidance = obsidianGuidanceFor(conversation, obsidian);
  return [...(taskImport ? [TASK_IMPORT_GUIDANCE] : []), conversation.bot ? BOT_TOOLS_GUIDANCE : worker ? null : [NORA_GUIDANCE, DEVICE_GUIDANCE, NORA_PROACTIVE_GUIDANCE].join(" "), conversation.bot && !worker ? `${BOT_WORK_GUIDANCE} ${DEVICE_GUIDANCE}` : null, CONTINUITY_GUIDANCE, worker || taskImport ? null : CHAT_CONNECTOR_GUIDANCE, obsidianGuidance, SECRETS_GUIDANCE, canUseBrowser ? BROWSER_GUIDANCE : null]
    .filter((part): part is string => !!part).join("\n\n");
}

/** A worker's brief and sandbox, which hold whether or not the runtime mounts Nora's tools. */
function workerGuidance(conversation: RunContextSubject): string | null {
  if (conversation.source?.kind !== "worker") return null;
  return joinGuidance(conversation.workspace.access === "read" ? READ_WORKER_GUIDANCE : null, WORKER_GUIDANCE) ?? null;
}
/**
 * App builders and task-import threads get only the connectors chosen for the job. Plain workers (no bot) get none — each connector's tool catalogue
 * is expensive and workers should inherit tools from a bot that opted in, or use none. Bot threads rely on `connectorIdsForBot`
 * (undefined here). Nora's own working threads keep every usable connector.
 */
export const connectorsChosenBy = (conversation: RunContextSubject): readonly string[] | undefined => {
  if (conversation.source?.kind === "app" || conversation.source?.kind === "task-import") return conversation.source.connectorIds;
  if (conversation.source?.kind === "worker" && !conversation.bot) return [];
  return undefined;
};
/** Coordinator chats (group and direct) run on Nora itself and get no per-run additions. */
const coordinated = (conversation: RunContextSubject): boolean => !!conversation.group || !!conversation.direct;

/** Asking thread first, then parents, so a chat can show a bot worker's connector authorize card. */
export const conversationIdsFor = (conversation: Pick<Conversation, "id" | "parentId">, parentOf?: RunContextParentLookup): readonly string[] => {
  const ids = [conversation.id];
  for (let parentId = conversation.parentId; parentId && ids.length <= ANCESTORS_MAX && !ids.includes(parentId);
    parentId = parentOf?.(parentId) ?? null) ids.push(parentId);
  return ids;
};

/**
 * Per-run additions kept out of the frozen conversation snapshot: the tool endpoint, connectors, guidance and saved notes. Notes are frozen
 * per thread in the guidance and later changes ride with the turn (see createMemoryDelivery), so the guidance stays cacheable.
 * `preview` describes the next run's additions without resolving an endpoint or freezing notes, for the context inspector.
 */
export function createRunContext(server: NoraToolServer, memory: BotMemoryStore, connectors: RunContextConnectors,
  accountConnectors: RunContextAccountConnectors = () => [], parentOf?: RunContextParentLookup,
  botHomeOptions?: { store: BotHomeStore; sharedWorkspacePath: (workspaceId: string, botId: string) => string | null },
  obsidian?: ObsidianVaultService): NoraRunContextSource {
  const delivery = createMemoryDelivery();
  const homeDelivery = createBotHomeDelivery();
  const pinnedObsidianByConversation = new Map<string, string | null>();
  const digest = (conversation: RunContextSubject) => memory.digest(memoryOwnerOf(conversation), conversation.workspace.projectId, MEMORY_DIGEST_CHARS);
  return {
    async resolve(conversation) {
      if (coordinated(conversation)) return { tools: null, connectors: [], toolGuidance: null, guidance: null, turnNotes: null };
      const sharedPath = conversation.bot && botHomeOptions
        ? botHomeOptions.sharedWorkspacePath(conversation.workspace.projectId, conversation.bot.botId)
        : null;
      const shouldLoadPinnedObsidian = Boolean(obsidian && !pinnedObsidianByConversation.has(conversation.id));
      const [tools, endpoints, homeBundle, loadedPinnedObsidian] = await Promise.all([
        server.resolve(conversation).catch((error: unknown) => { console.error("Nora tools are unavailable for this turn", error); return null; }),
        connectors.endpoints(connectorSubjectOf(conversation), connectorsChosenBy(conversation), conversationIdsFor(conversation, parentOf))
          .catch((error: unknown) => { console.error("Connectors are unavailable for this turn", error); return []; }),
        conversation.bot && botHomeOptions
          ? buildBotHomeContext(botHomeOptions.store, conversation.bot.botId, sharedPath, conversation.bot.guidance)
            .catch((error: unknown) => { console.error("Bot home context is unavailable for this turn", error); return null; })
          : Promise.resolve(null),
        shouldLoadPinnedObsidian && obsidian
          ? obsidian.readPinnedNotesDigest(conversation.workspace.projectId)
            .catch((error: unknown) => { console.error("Obsidian pinned notes are unavailable for this turn", error); return null; })
          : Promise.resolve(undefined)
      ]);
      if (shouldLoadPinnedObsidian) {
        pinnedObsidianByConversation.set(conversation.id, loadedPinnedObsidian ?? null);
      }
      const pinnedObsidianGuidance = pinnedObsidianByConversation.get(conversation.id) ?? null;
      const notes = delivery.forRun(conversation.id, digest(conversation));
      const home = conversation.bot && botHomeOptions ? homeDelivery.forRun(conversation.id, homeBundle) : { guidance: null, turnUpdate: null };
      const turnNotes = [home.turnUpdate, notes.turnNotes].filter((part): part is string => !!part).join("\n\n") || null;
      return { tools, connectors: endpoints, accountConnectors: accountConnectors(connectorSubjectOf(conversation)),
        toolGuidance: tools ? toolGuidance(conversation, obsidian) : null, guidance: joinGuidance(workerGuidance(conversation), home.guidance, notes.guidance, pinnedObsidianGuidance) ?? null, turnNotes };
    },
    preview(conversation) {
      if (coordinated(conversation)) return { tools: false, connectors: 0, toolGuidance: null, notesGuidance: null, turnNotes: null };
      const tools = server.running();
      const notes = delivery.peek(conversation.id, digest(conversation));
      return { tools, connectors: connectors.activeCount(connectorSubjectOf(conversation), connectorsChosenBy(conversation)), toolGuidance: tools ? toolGuidance(conversation, obsidian) : null, notesGuidance: notes.guidance, turnNotes: notes.turnNotes };
    }
  };
}
