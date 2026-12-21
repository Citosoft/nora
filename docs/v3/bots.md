# Bots

Status: proposal drafted and owner decisions B1–B7 recorded on 2026-11-13, with direct chats (B8–B11) added on 2026-11-14 (see [decision record](#decision-record)); the owner approved building it the same day. All five slices are implemented as of 2026-11-13; see the implementation notes under each section and the remaining gaps under [Implementation slices](#implementation-slices).

## Summary

A **bot** is a named teammate the user configures once and then talks to: it has a role, standing instructions, a chosen provider/model, its own memory and an animated blob avatar. Bots can be defined globally or per workspace, can ask each other for help, and can be added to **group chats**.

The central design rule: **a bot is an identity a thread runs as, not a new kind of session.** A conversation with a bot is an ordinary v3 thread with a bot snapshot attached, executed by the same engine, providers, review, checkpoints and sidebar. Bots add a face, standing instructions, a fixed binding and memory; they do not add a second execution path.

## Goals and non-goals

Goals:

- Configure bots globally and per workspace, mirroring the existing role scoping (app default with workspace overrides).
- Give each bot a role, instructions and a selected provider/model that every thread with it uses.
- Give each bot durable, user-visible and editable memory.
- Let bots ask each other questions and take part in group chats.
- Make bots feel personable through procedurally generated, animated blob avatars whose motion carries thread status.
- Avoid confusion with threads, roles and native subagents.

Non-goals:

- A separate execution engine, chat shell or "bot mode".
- Bots acting without a user-initiated turn, other than the routines the user schedules (see [Routines](#routines)). (Loops/workflows may target a bot later; out of scope here.)
- Cloud sync or sharing of bot memory between machines.
- Broadening permissions. Like roles, a bot never grants capabilities, tool access, sandbox policy or credentials beyond the effective workspace/provider policy.

## Vocabulary

Use **bot** everywhere in UI and code. The v3 work deliberately merged "agent" into **thread** (D45); do not reintroduce "agent" for this feature. "Subagent" remains reserved for provider-native delegation shown inside a thread (D21).

| Term | Meaning |
| --- | --- |
| Bot | A saved definition: name, role, instructions, provider binding, avatar, scope. |
| Bot thread | An ordinary conversation bound to one bot. |
| Group chat | A conversation with two or more bot members plus the user. |
| Memory | Durable notes a bot keeps, scoped to the bot and optionally to a workspace. |
| Nora | The default, bot-less assistant. Plain threads stay exactly as they are today. |

## How this builds on existing surfaces

| Need | Existing mechanism | Bot use |
| --- | --- | --- |
| Global + workspace scoping | `Personalization.defaultRole` / `workspaceRoles`, resolved by `effectiveRole()` in `shared/personalization/profiles.ts` | Same resolution order for the bot catalog: workspace definitions override or hide global ones. |
| Standing instructions | `conversation.role` guidance snapshot, appended to the Claude system prompt, Codex `developerInstructions` and ACP guidance | A `conversation.bot` snapshot uses the same guidance channel and replaces role guidance in bot threads (B5). |
| Model selection | `providerBindingSchema` in `shared/conversations/contracts.ts` | A bot stores a binding; selecting the bot fills the draft's binding. |
| Cross-thread context | `threadReferenceSchema` and run `handoff` | Bot-to-bot asks and group-chat context deltas are passed as thread references, not raw transcript copies. |
| Nested activity display | `subagent` timeline item | "Ada asked Rex" renders as a subagent-style card linking to Rex's thread. |
| Parent/child conversations | `conversation.parentId` (D22) | Group-chat member threads are children of the group conversation. |
| Writer conflicts | `main/execution/workspaceConflict.ts` (D10) | Unchanged; bots that write are subject to the same admission. |

## Domain model

All contracts live in `shared/` with zod schemas, and types in `shared/types/bots/*.types.ts`, following the repository rules.

### Bot definition

```ts
interface BotDefinition {
  id: string;               // stable; slug for file-backed workspace bots
  name: string;             // 1–40 chars, unique within effective catalog
  role: string;             // one-line purpose shown under the name, e.g. "Release manager"
  instructions: string;     // standing instructions, bounded (e.g. 8,000 chars)
  binding: BotBinding;      // provider kind, instance, model, reasoning, permission policy
  avatar: BotAvatar;
  memory: { enabled: boolean };
  scope: { kind: "global" }
    | { kind: "workspace"; workspaceId: string; storage: "shared" | "private" }; // B1
  revision: number;         // increments on every instruction/binding change
}

interface BotAvatar {
  seed: number;             // deterministic generation
  palette?: BotAvatarPalette;  // optional pins; unset parts derive from seed
  shape?: BotAvatarShape;      // "circle" | "squircle" | "pill" | … | "hexagon"; see Avatar
  eyes?: BotAvatarEyes;
}
```

### Catalog resolution

The effective catalog for a workspace is: global bots, then shared workspace bots, then private workspace bots, each layer overriding an earlier bot with the same `id`, minus bots the workspace hides. A private bot therefore lets one user customise a shared bot without changing the repository. This is a pure helper beside `effectiveRole()`, with unit tests for override, hide and name-collision cases.

### Thread binding

Add an optional `bot` snapshot to `conversationSchema`, next to `role`:

```ts
interface BotSnapshot {
  botId: string;
  revision: number;
  name: string;
  avatar: BotAvatar;
  guidance: string;         // composed bot instructions, frozen at creation
}
```

Snapshot semantics match roles exactly: editing a bot affects **new** threads only. Existing threads keep their saved instructions and binding, including queued work and resumed native sessions. A visible indicator ("Ada · revision 3 — edited since") explains why an old thread behaves differently, with **New thread with Ada** as the deliberate way to adopt changes. Memory is the exception: it is read live per run (see below), because it is data, not instructions.

Guidance composition order: Nora system guidance → bot instructions → question guidance. Bot threads do **not** include the user's app or workspace role (B5): the conversation's `role` is `null` when `bot` is set, and the schema rejects both being present. The bot block states that it does not change capabilities or permissions, using the same wording pattern as `snapshotRole()`. Group-chat member threads follow the same rule.

The snapshot also records the effective binding. A per-thread model override (B4) is stored on the conversation's `provider` binding as usual and flagged as an override, so the header can show "Ada on Sonnet (override)" and **Use Ada's model** can restore it for later turns.

### Group chat

A group chat is a conversation with a `group` descriptor instead of a single bot:

```ts
interface GroupDescriptor {
  members: GroupMember[];   // 2–6 bots (B6)
  writer: string | null;    // botId allowed write access, or none
  hopLimit: number;         // bot-to-bot replies per user message, default 4
}
interface GroupMember { botId: string; threadId: string; } // hidden child thread per member
```

Each member has its own child conversation (`parentId` = group) with its own native session, bot snapshot and binding, so providers never share a native session and every member keeps model-appropriate context. The group's visible timeline is a projection: user messages plus each member's final reply, attributed with an `author`. A member's tool activity is available by expanding its reply or opening its child thread, consistent with D21/D22.

Timeline change: message items gain an optional `author: { kind: "bot"; botId; name; avatar }`; the name and avatar are kept so history still renders after the bot changes or is deleted. Unattributed assistant messages remain Nora/the thread's single bot.

### Memory

```ts
interface BotMemoryEntry {
  id: string;
  botId: string;
  workspaceId: string | null; // null = applies everywhere this bot runs
  text: string;               // ≤ 1,000 chars
  source: { kind: "bot"; conversationId: string; runId: string } | { kind: "user" };
  createdAt: string;
  updatedAt: string;
}
```

Stored in a dedicated SQLite file (`bot-memory.sqlite` in Nora's state directory, separate from the execution store), owned by `main/bots/memory/store.ts`. Entries are written when a bot calls `remember`, when the user adds one, or by the background memory review below (B2, revised 2026-11-13). Entries are plain text the user can read, add, edit and delete from the bot's info panel and editor. Memory is **never** instructions: it is delivered inside a delimited block labeled as notes, subordinate to system and user instructions, and is excluded from permission decisions.

Delivery per run:

1. A bounded digest (the most recently saved or edited applicable entries, up to 4,000 characters) is attached to the run's instruction context, followed by a count of the entries that did not fit and a pointer to `recall`.
2. The `recall` tool searches the rest with SQLite full-text search (FTS5, porter stemming, each word a prefix term, best match first).

**Background memory review** (`main/bots/memory/review/`). So notes do not depend on the model remembering to call `remember`, a scheduler watches completed turns (compaction turns excluded) of every bot and Nora thread except group chats, and reviews a thread after 10 new turns, after 10 minutes of quiet, or when it is settled. Reviews run one at a time on their own source and model, chosen under Memory in Settings → Bots and separate from simple tasks (the Claude or Codex runtime with any of its models, or the Cloud API; on-device models are not offered because a review's notes and transcript do not fit their context), read only messages newer than the thread's cursor (`bot_memory_reviews` in `bot-memory.sqlite`; marked before the model call, so a failing model never re-reads the same messages), and skip the model when no new user message arrived. The model sees the owner's applicable notes (newest 12,000 characters, each marked as written by the user or the assistant) and the newest 24,000 characters of the conversation, and answers one JSON object of at most 10 add, update and forget operations; most answers are empty. The operations go through the same checks as the tools (`main/bots/memory/editable.ts`): only the owner's notes that apply in the thread's workspace, never notes the user wrote. Added notes carry source `review` and show as "Saved automatically". **Automatic memory** in Settings → Bots turns it off; the setting is read at each review. Because reviews spend the user's subscription or API usage, every review that calls a model is logged in `memory-reviews.sqlite` (`main/bots/memory/review/log.ts`, kept 90 days) with its thread, owner, source, model, duration, outcome and the tokens the source reported; Settings → Bots shows the last 7 days' totals and the 20 most recent reviews. Turns completed before a restart are not reviewed until the thread has a new turn.

**Keeping notes tidy.** Every note in the digest and in `recall` results carries its id in brackets. `remember` with `memory_id` replaces the text of a note the thread's own bot saved, and `forget` deletes one, so bots correct and merge notes instead of piling up near-duplicates; saving identical text twice in the same scope keeps the first note. Notes the user wrote, and notes scoped to another workspace, are refused for both: only the user changes those.
3. Guidance with the tools tells the thread that only notes carry over: save preferences, decisions and lasting facts with `remember` before finishing, and when work continues, look back with `recall` or `list_threads`/`read_thread`.

**Nora's memory.** Nora, the built-in global assistant, keeps notes like any bot under the reserved id `nora` (`NORA_BOT_ID` in `shared/bots/catalog.ts`; `knownBotIds` always includes it, so a new bot named Nora gets `nora-2`). Every bot-less thread reads and writes them, and Nora's row in the Bots sidebar opens an info panel with its threads and notes.

**Looking back at earlier threads.** Bot threads also get `list_threads` and `read_thread`, limited to threads run as the same bot (including its ask and group-member threads); Nora threads see every thread.

**Prompt caching.** Providers cache a conversation behind its system prompt, so notes that change in the guidance would make the next turn re-read the whole conversation uncached, and Nora's notes are shared by every Nora thread. `main/bots/memory/delivery.ts` therefore freezes the digest into a thread's guidance on its first run (per app session) and never changes it; later changes (added or edited notes, and frozen notes no longer among the newest) travel as a `<nora_note_update>` block in front of the next user instruction (`instructionWithTurnNotes`, used by the Claude, Codex and ACP adapters), sent only when it differs from the last block. This also gives ACP agents, whose guidance is fixed when the session opens, the changes they previously never saw. After an app restart a thread freezes its notes again once.

## Nora tool server

**Implemented 2026-11-13 (owner decisions N1–N2).** Nora itself is the built-in global bot: default (bot-less) threads *are* the Nora assistant, listed first in Bots mode with the app mark rather than a blob (B7 still holds), and the Talk to picker's Nora option is the same thing (N1). Those threads get Nora's app tools; bot threads get a smaller set (see below). `create_bot` saves immediately without an approval prompt, and the bot appears in the window at once through a pushed personalization change (N2). The server is a loopback-only, stateless streamable HTTP MCP endpoint (`main/nora-tools/`) started on first use, with one bearer token per conversation; the token is the only way a call learns its thread and workspace. Claude receives it as an SDK `mcpServers` entry with Nora's tools pre-allowed, Codex as per-thread `mcp_servers.nora.*` config overrides, and ACP agents only when they advertise HTTP MCP support. Implemented tools, all scoped to the calling thread's workspace unless asked otherwise, grouped by domain under `main/nora-tools/tools/` with operations under `main/nora-tools/operations/`, and described once in `shared/nora-tools/catalog.ts`:

| Domain | Tools | Notes |
| --- | --- | --- |
| Bots | `create_bot`, `update_bot`, `list_bots` | Explicit provider/model is checked against the provider's catalog; edits bump the revision and only affect new threads. |
| App | `list_workspaces`, `list_models` | Models come from each provider's catalog for the thread's checkout. |
| Threads | `list_threads`, `read_thread` | Reads final user and assistant messages only, never tool output; bounded per message and per call. |
| Secrets | `request_secret`, `list_secrets`, `run_with_secrets`, `delete_secret` | Nora and bot threads. The value is typed into a dialog in the chat and sent over its own IPC channel (`secrets:request`) to `main/secrets/`, which keeps it in `secrets.json` encrypted with a keychain-held key (`safeStorage`; saving is refused when no keychain is available). It never enters the execution store or a tool result. `run_with_secrets` runs a command in the thread's workspace with the named secrets as environment variables after the user approves it in the same dialog, and redacts them from the output; threads with read-only workspace access cannot use it. Settings → Vault lists every saved secret (never values) and adds, replaces or deletes them over `secrets:vault`. |
| Tasks | `list_tasks`, `create_task`, `move_task` | Project workspaces only; `create_task` goes through the workspace service's `createWorkspaceTaskFile`. |
| Workflows | `list_workflows`, `create_workflow`, `update_workflow`, `run_workflow`, `read_workflow_run`, `control_workflow_run` | Nora threads only, project workspaces only. Saves and runs go through the app's `LoopRunner`, so validation matches the Workflows tool and every save is broadcast (`loop-definition:changed`). Runs use the thread’s registered local or mounted workspace even when another workspace is selected (a new `loop/…` worktree for Git projects, the project folder otherwise). |

Apart from `forget`, which deletes only a note the thread's own bot (or Nora) saved, and `delete_secret`, none of the tools delete anything or start model work. Deleting bots or tasks, settling threads and starting threads (`ask_bot`) are deliberately left to the window for now. Settings → MCP Servers lists it first as a built-in row (status, tools, where it applies), because runtimes never report it. Bot threads get `ask_bot`, `list_bots`, `remember`, `recall`, `forget` and `list_threads`/`read_thread` for their own threads, plus `group_history` when they answer in a group chat; Nora threads get the app tools plus `ask_bot`, `remember`, `recall` and `forget`; group chats get none. The catalog marks each tool's audience.

Memory, bot-to-bot asks and group posting need tools the model can call. Nora currently passes user MCP servers to providers but does not host its own. Add one Nora-owned MCP server in `main/bots/`, started on demand and injected into the session configuration by each adapter:

| Tool | Behavior |
| --- | --- |
| `remember(text, scope)` | Adds a memory entry; scope is `bot` or `workspace`. Shown in the timeline as a compact "Remembered" item. |
| `recall(query)` | Searches the bot's memory; returns at most N entries. |
| `ask_bot(bot, message)` | Runs a turn in the caller's thread with the target bot (creating it on first use), passes a thread reference for context and returns the reply. |
| `list_bots()` | Lists the effective catalog for the current workspace (name, role only). |

Only threads bound to a bot receive the server. Tools are capability-gated per provider: Claude and Codex accept MCP configuration natively; ACP agents receive it only where the agent advertises MCP support in `session/new`. Where unsupported, the bot still works with instructions and a read-only memory digest, and the UI says memory writes and asks are unavailable for that model (D17: no decorative controls).

### Bot-to-bot safety

- `ask_bot` calls count against the originating user message's hop limit (default 4, shared across a group chat). Exceeding it returns a tool error the model can explain.
- A bot cannot ask itself, and a chain cannot revisit a bot already waiting on it (no cycles).
- The target runs with its **own** binding and permission policy, never the caller's broader one. Approvals it raises surface in the user's attention flow like any other thread (D19, D36).
- The target thread is a real, navigable conversation (D22), so the user can always inspect what was asked and answered.

## Routines

**Implemented 2026-11-15.** A routine is a saved instruction a bot runs on a schedule, modelled on OpenBot's agent routines. A bot can have up to 20. Contracts are in `shared/bots/routines/` (`contracts.ts`, the schedule arithmetic in `schedule.ts`, one-line descriptions in `describe.ts`, starting points in `templates.ts`). Main-process code is in `main/bots/routines/`: the store `bot-routines.sqlite`, the scheduler, run dispatch and the run prompt. IPC uses `bot-routines:request`, and `bot-routines:changed` is pushed with the bot's id.

| Field | Meaning |
| --- | --- |
| `schedule` | `hourly`, `daily`, `weekdays`, `weekly`, `monthly`, `interval` (every N minutes, hours or days from an anchor), `custom` (five-field cron) or `once`. Every kind except `interval` is read in the routine's `timezone`, which handles daylight-saving gaps and repeated hours. Runs are never closer than 3 minutes apart. |
| `instruction` | What the bot is asked to do on each run. The run prompt says that a schedule started the turn, when it was due on the routine's clock, and that the user may not be watching. |
| `workspaceId` | Where the work happens. A workspace bot's routine always uses the bot's own workspace. |
| `runIn` | `chat` posts the run into the bot's direct chat. The run is pinned to the routine's workspace (`workspaceId` on the submit command and run), so the chat's "Working in" choice and its router only choose among threads there. `thread` keeps one thread for the routine and reuses it across runs. |
| `missedPolicy` | For occurrences that came due while Nora was closed. `skip` records them on one cancelled run with a count. `run-once` runs the newest one when Nora opens. One-time routines default to `run-once`. |
| `active`, `nextRunAt` | Paused routines have no next run. A one-time routine pauses after it runs, and can only be resumed with a future time. |

Scheduling:

- One timer covers every bot. It is armed for the earliest due routine, and creating, editing, pausing or deleting a routine re-derives it.
- If the app wakes late, occurrences collapse to the newest due one; they are never replayed as a burst.
- An occurrence is skipped, and recorded as skipped, while the routine's previous run is still going.
- Runs left unfinished by a previous app session are marked interrupted on start.
- **Run now** starts a run without moving the schedule.
- Routines run only while Nora is open.

Routines appear in the bot's info panel in Bots mode. The panel lists each routine with its schedule, next run and last result, the controls Run now, Pause/Resume, Edit and Delete, and the recent runs, which link to the threads they worked in. The editor offers seven templates, such as a morning briefing, a pull request sweep, a weekly summary and a dependency check.

**Calendar.** Routines in the Bots sidebar, or the Routines tab of the Bots home, shows every bot's routines on a calendar. It has month, week (the default) and day views, on the viewer's clock. Past days show runs from history, placed at the occurrence they stood for and coloured by outcome. Later days show occurrences planned from each schedule by the same code the scheduler uses (`shared/bots/routines/calendar.ts`). Requests over IPC are capped at 62 days (`bot-routines:calendar`), and each routine plans at most 500 occurrences per range. Clicking a run opens a popover with its details and actions: open the run's thread, edit, run now, and pause or resume.

**Event triggers (2026-12-04).** A routine's optional `trigger` replaces its clock (the `schedule` field is kept but unused while it is set):

- `connector-poll` calls one of the bot's connector tools directly every `pollMinutes` (`main/bots/routines/connectorPoll.ts`), with no model call. An optional JSONata `select` picks the items and `idField` names their stable id (otherwise `id`, `url`, `key`, `sha`, `slug` or a hash). The first poll stores fingerprints in `routine_poll_state` as a silent baseline. Later polls wake the bot with an `event` run only for new or changed items, and the run prompt lists them (up to 12). **Run now** polls and sends the current items even when nothing changed.
- `after-routine` runs when `sourceRoutineId` finishes, either on success only or `onStatus: "any"`, with the upstream report or error in the prompt. Chains that would cycle are refused, and a chain stops after 4 hops.

**Guardrails.** A bot's `guardrails` (`shared/bots/guardrails.ts`) apply to all of its routines:

- `quietHours`: a wall-clock window in its own timezone. `skip` records a due run as cancelled, and `defer` moves it to the end of the window.
- `autoPauseAfterFailures`: pauses a routine after N consecutive failures (3 by default, 0 turns it off) and records `autoPausedReason`. A success, or resuming the routine, resets the count.
- `maxRunsPerDay`: caps the bot's routine runs in any rolling 24 hours, and runs over the cap are recorded as skipped.

`list` returns 24-hour and 7-day activity stats for the panel.

**Models.** A bot may set a `routineBinding`, a lighter model that routine threads try first, and a `fallbackBinding` that is used when the earlier choice's provider is unavailable or no longer offers the model (`resolveBotRunnableBinding` in `main/bots/conversations/runner.ts`). A bot with neither keeps the single-binding path.

Not adopted from OpenBot (yet): webhook and local-script triggers.

## Group chat turn policy

1. **@mentions first.** Mentioned members reply in mention order; `@everyone` asks every member in member order. Neither needs a model call. Members' replies can @mention by name only, never `@everyone`.
2. **No mention → router.** A cheap text-generation call (the existing `textGeneration` path) picks zero to two members from names, roles and the latest message.
3. **Router has nobody → lead.** A group may name one member as its **lead** (chosen in New group; optional). The lead answers anything the router returns no one for or fails on, and its prompt tells it so. Without a lead, the group shows "Nobody picked this up — @mention a member" rather than forcing a reply. Groups created before leads existed parse with `lead: null`.
4. **Bots may @mention each other** in replies; each counts as a hop.
5. **One member runs at a time.** Replies are sequential, with the speaking member's avatar animating. This keeps the transcript readable and avoids concurrent writers.
6. **Access:** members default to read access. At most one member is the group's writer; changing it is an explicit control. Workspace admission and conflict handling (D10) are unchanged.
7. **Stop** in a group stops the active member and clears the pending speaker queue; queued user messages behave as in D18.

Each member receives, per turn, the group messages since its last reply (up to 40,000 characters, oldest cut first), not the full history, keeping native contexts bounded; its own native session already holds what came before. When the catch-up is cut, the prompt says so and the member can page back through the group with the `chat_history` Nora tool, which only bot threads whose parent is a group or direct chat get.

**Work thread visibility.** Each member's child thread (and each direct chat's work thread) holds its tool calls, approvals and questions. A sidebar preference (`workThreads`, read from the older `memberThreads` key; Thread view options, the eye button beside Groups in the Bots sidebar, or the one in a chat's header) lists those threads or hides them. Every chat reply links to the exact thread behind it (**View work**, from the message's `workThreadId`). While hidden, a work thread still appears in lists whenever it needs attention, because a pending approval there blocks the chat's reply.

## Scoping and storage

- **Global bots:** stored in app settings via the existing settings store, under a `bots` key validated with the same untyped-boundary pattern as `readPersonalization()`.
- **Workspace bots (B1)** are either shared or private, chosen per bot in the editor:
  - **Shared:** a directory at `.nora/bots/<slug>/` (`bot.json`, `SOUL.md`, optional `TOOLS.md`, `HEARTBEAT.md`, `BOOTSTRAP.md`, and `skills/<id>/SKILL.md`) or legacy single-file `.nora/bots/<slug>.md` in the workspace, so teams can review and share it in version control. Plain-folder and Personal workspaces use the same path.
  - **Private:** stored in local settings per workspace ID; nothing is written to the workspace.
  - Switching a bot between shared and private moves its definition and keeps its `id`, so threads and memory stay attached. Making a bot shared shows which file will be created; making it private asks whether to delete the repo file, since others may rely on it.
- **Bot home directory (`~/.nora/bots/<id>/`):** Every bot has a local file-backed home directory holding `SOUL.md`, `USER.md` (layered on top of global `~/.nora/USER.md`), `MEMORY.md`, `TOOLS.md`, `HEARTBEAT.md`, `BOOTSTRAP.md`, daily episodic logs under `memory/YYYY-MM-DD.md`, and bot-owned skills under `skills/<skill-id>/SKILL.md`. For workspace-shared bots, repo-safe files (`SOUL.md`, `TOOLS.md`, `HEARTBEAT.md`, `BOOTSTRAP.md`, shared `skills/`) live in `.nora/bots/<id>/` while personal files (`MEMORY.md`, `USER.md`, `memory/YYYY-MM-DD.md`) stay strictly local. Changes to bot home files travel to long-lived threads via prompt-cache-safe `<nora_bot_home_update>` turn deltas (`main/bots/home/delivery.ts`).
- **Knowledge files (`~/.nora/bots/<id>/knowledge/`):** reference files the user attaches in the bot editor (Markdown, text, JSON/YAML/TOML, CSV/TSV, code and PDF; up to the limits in `shared/bots/home.ts`). PDF text is extracted with pdf.js (the `unpdf` package, `main/bots/home/pdfExtract.ts`) and cached under `knowledge/.extracted/`. A bot's `recall` searches its knowledge files alongside its Markdown memory, and `read_bot_knowledge` reads one in full. Knowledge is always local and never written to the repository.
- **Bot self-management & heartbeat:** Bot threads get `read_bot_file`, `write_bot_file`, `read_bot_skill`, `append_daily_log`, and self-scoped `list_routines` / `create_routine` / `update_routine` / `remove_routine` (respecting `capabilities.canManageRoutines`). Routines can opt into `useHeartbeatFile` (attaching `HEARTBEAT.md`) and `quietWhenOk` (suppressing chat posts when the bot replies `HEARTBEAT_OK`). Bots also support per-bot `capabilities` (`defaultAccess`, `allowedTools`, `disallowedTools`, `canManageRoutines`).
- **Workspace hides of global or shared bots:** stored locally per workspace ID alongside `workspaceRoles`.
- **Memory:** always local to the machine, never written to the repository.
- Invalid bot files surface as a non-blocking error on the bot list with the parse message; they never break the catalog.

Remote (SSH) workspaces read workspace bot files through the owning host, consistent with remote ownership; memory remains on the local machine keyed by workspace ID.

## User experience

### Creating and editing bots

- **Settings → Bots** lists global bots with avatar, name, role and model. **New bot** opens the bot editor.
- **Workspace settings → Bots** shows workspace bots plus inherited global bots with an on/off toggle per workspace.
- **Bot editor** (one dialog for create and edit, in two columns that stack on narrow windows: avatar, name and role, model and availability on the left; instructions and, for existing bots, memory on the right): avatar preview with Reroll and optional shape/colour/eyes pins; name; role line; instructions (multiline, with a starter template); provider/model/reasoning using the existing model picker; memory on/off; scope (global or this workspace) and, for workspace bots, **Shared with the repository** or **Private to you**. Saving shows "Applies to new threads".
- **Bot info panel** (`BotInfoPanel`, opened from a bot's row in the Bots sidebar, by its info button or context menu): a non-modal side panel with the bot's role, model, availability, instructions, memory (add, edit, delete), recent work and groups, plus Message, Edit and Delete. It does not yet open from avatars elsewhere, such as thread rows or message authors.

### Talking to a bot

**Direct chats (B8–B11, 2026-11-14).** Each bot has one persistent **direct chat** (a conversation with a `direct` descriptor: the bot's face, its scope and the workspace new tasks start in). It replaces the former Talk to picker; existing bot threads stay readable.

- **Work thread tabs.** The chat's top row holds a **Chat** tab and one tab per unsettled work thread (oldest first, with a working or waiting marker and its workspace). A work tab shows that thread's activity read-only, with its waiting requests and **Open thread** for the full thread; a reply's **View work** selects its tab (a settled thread gets a tab while selected). The composer stays on every tab and always writes to the chat.
- **Messages only.** Direct and group chats render in `ChatConversationPanel` (`renderer/components/app/panels/chat/`): user bubbles, bot replies with face and name, short notices, a "working in …" line while a bot works, and pending approvals or questions from the chat's work threads as inline cards (the same controls as the attention tray, which then skips them). There is no model, checkout, attachment or insights control; the composer has only the message, Send/Stop and, for a direct chat, **Working in {workspace}**.
- **Work threads per task.** Each user message is a run on Nora's `DirectCoordinator` (`main/bots/direct/`). A cheap router call (`createDirectRouter`) decides whether the message continues an open work thread or starts a new task, and in which workspace; an answer naming no open thread or allowed workspace falls back to the latest open thread in the chat's working workspace, or a new one there (`resolveDirectRoute`). A new task gets a fresh child thread with the bot's own model and **write** access in that workspace; its prompt carries the chat so far, so the conversation carries over, while a continuing thread gets only what is new since it last replied. The reply is posted to the chat with `author` and `workThreadId`.
- **Any workspace.** A global bot's chat is stored in the Personal workspace (or the workspace it was first opened from when there is none) and opens in whichever workspace is focused; its work can run in any workspace where the bot is available. A workspace bot's chat lives in, and only works in, its own workspace. Direct chats are not listed in workspace thread lists; the bot's row in the Bots sidebar opens them.
- The chat keeps the bot's name as its title (no automatic retitling), gets no Nora tools itself, and is skipped by the background memory review; its work threads keep notes as usual.
- **@mention a bot in an ordinary thread** = a one-off ask via `ask_bot`. The answer renders inline as an attributed card with the bot's avatar. The thread does **not** become a group chat; nothing changes type implicitly.
- **New group** is a separate entry that opens the same New thread screen in group mode with a member picker. Members come from the current workspace's effective catalog only (B3), up to six (B6).

### Bots home

Choosing Bots in the mode strip (or the home button while in Bots mode) shows **Bots home** in the center whenever no thread is open; Threads mode keeps the workspace home. It shows a card per bot (Nora first, then the workspace's bots, then global ones) with its face state, role, model and thread count, and **Message** (Nora: **New thread**) and **Edit**; then the workspace's group chats with **New group**; then **Start from a template**. With no bots yet, an introduction explains roles and models, memory and bots working together, and points at creating one or asking Nora. Templates (`shared/bots/templates.ts`) open the bot editor prefilled with a name, role, instructions and a pinned face; the model is chosen there before saving. Each template is tagged with the roles it suits; templates for the workspace's effective role are shown first as "Suggested for …" and the rest under "More templates", so none are hidden. A custom role gets General's suggestions. Instructions are the same whichever role picks a template.

### Navigation

- Bot threads use the bot's avatar in place of the status icon in `ThreadRow`; the avatar's animation state carries the same status (with a non-colour, screen-reader label, per D35).
- Group chats show up to three stacked avatars.
- Plain Nora threads keep their existing status icons and Nora branding; Nora has no blob avatar (B7).
- The sidebar has two modes, switched from a narrow vertical strip on the sidebar's outer edge (Threads and Bots icons). The strip stays visible when the sidebar collapses, follows the sidebar when sidebars are swapped, and the chosen mode is remembered across launches. Threads mode is unchanged. Bots mode lists the focused workspace's own bots, then global bots; each shows its aggregate avatar state; a click opens the bot's chat (Nora starts a new thread) and the chevron lists the threads it works in. In Bots mode the primary button becomes **New bot**.
- The workspace home may show the effective bot roster as quick-start entries.

### Avatar

Procedurally generated from `seed`, with optional user pins:

- **Body:** one of a broad vocabulary of distinct, soft shapes so bots are recognisable by silhouette alone: circle, squircle, pill, pebble, egg, drop, cloud, flower, clover, sparkle, star, heart, ghost, shield, leaf, triangle, pentagon and hexagon. Each shape is defined once as a closed outline (vertices, a polar function or a parametric curve), then rounded with corner-cutting (Chaikin) smoothing and normalised to the avatar box, so every corner is soft and no edge is jagged. Shapes whose visual centre is off-centre (triangle, drop, ghost, shield, star) carry a face offset and scale so the face sits comfortably inside. The shape list is inspired by the wide, playful shape sets in current AI bot products, but Nora's eye styles and expressions are its own, not copied from another product. The body is **static**: its path is computed once from the seed and pins, and never moves, morphs, breathes or bounces. Each bot's silhouette stays a stable, recognisable identity.
- **Face:** two eyes only, no mouth. Eye styles are dot, oval or white-with-pupil. All expression comes from eye position, shape, lids and blinks. **Only the eyes animate.**
- **Palette:** fill from a fixed set of ramps; face ink is that ramp's darkest stop, so it reads on both light and dark themes.
- **States** (mapped from thread/run state):

| Thread state | Avatar behavior |
| --- | --- |
| Idle | Periodic blink, occasional glance |
| Running (thinking/tools) | Eyes look up and drift side to side |
| Streaming reply | Eyes bob and squash in a quick rhythm |
| Awaiting approval/input | Wide eyes looking straight out, occasional double blink |
| Failed | Half-closed lids, eyes looking down |
| Settled/archived | Closed, curved eyes, drifting "z" |

One SVG component (`renderer/components/app/shared/BotAvatar.tsx`) with pure helpers in `logic/`: a body-geometry helper (unit-testable: same seed → same path, memoized per avatar) and a face helper that maps state and time to eye geometry. Only the face layer re-renders on animation frames; the body path is a static element. A single shared animation clock drives all visible avatars to avoid one `requestAnimationFrame` loop per row; off-screen avatars pause. `prefers-reduced-motion` renders a static face per state. Sizes: 20px in rows and mentions, 32px in message attribution, 84px in the editor and profile.

## Implementation slices

Status on 2026-11-13: all five slices are implemented. Deliberate differences from the plan above:

- **Memory has no on/off toggle.** Every bot can keep notes; the bot's settings show them all and let the user add, edit and delete them. Notes live in `bot-memory.sqlite` in Nora's state directory, keyed by bot id; deleting a bot does not delete its notes, so recreating a bot with the same id brings them back.
- **@mentions:** in group chats the composer suggests members as you type `@` (arrow keys, Enter or Tab to insert, Escape to dismiss). In Nora threads the composer suggests the workspace's bots the same way, and Nora is told to pass @mentioned bots' requests on with `ask_bot`. Bot threads get no suggestions; an @mention there is just text.
- **Asked bots run read-only** (`access: "read"`) so an ask never collides with the caller's writes; groups give write access only to the chosen writer.
- **Long tool calls.** `ask_bot` waits up to 15 minutes; Claude gets `MCP_TOOL_TIMEOUT` and Codex `mcp_servers.nora.tool_timeout_sec` raised to match. ACP agents use their own limits.
- **Group chats run on a `nora` coordinator provider** (`main/bots/groups/`), so queueing, Stop, failures and restart recovery come from the normal run lifecycle. A coordinator run interrupted by quitting the app is reconciled as interrupted; finished member replies are kept.
- **Model revert.** A bot thread on another model shows "(model override)" and, while idle, **Use {bot}'s model**, which reopens the model picker set to the bot's saved model (keeping the thread's permission policy on the same provider); the next send switches with the normal handoff.
- **Waiting on the user.** Every native thread, including asked bots' and group members' child threads, raises a desktop notification for a new approval or question while Nora is not focused ("Rex needs your approval · asked by Nora"), controlled by General → Desktop notifications; clicking it opens that thread. The macOS and Linux Dock badge counts waiting requests. A thread whose descendant bot is waiting is marked for attention on its own row, with a chip that opens the waiting thread, so hidden member threads are never silent. Inside the window, requests waiting in any thread other than the one on screen gather in one bottom-right tray ("N waiting for you"), one row each: who and what, the command, files or choices beneath, then **Decline** and **Allow** (the narrowest allow option) for approvals or an **Answer** menu for a single short single-choice question. A ⋯ menu holds the other options (allow for the session, always allow, Stop task), **Open thread** and **Hide**, which leaves the request waiting in its thread. The tray collapses to an "N waiting" pill. The caller of `ask_bot` itself is not told; it keeps waiting until the asked bot finishes.
- **Ask cards.** An `ask_bot` call renders as its own card in the caller's timeline (who was asked, the question, the reply or error, and **Open {bot}'s thread**) instead of inside the turn's tool activity. Replies and errors carry the asked thread as `(thread <id>)`, formatted and parsed in one place (`shared/nora-tools/askBot.ts`).

Each slice is complete through contracts, main, IPC, renderer and tests before the next; no partial migrations.

1. **Contracts and catalog.** Bot, avatar, snapshot, group and memory schemas; catalog resolution helper; settings persistence for global bots; workspace file reader; tests for resolution and parsing.
2. **Bot threads.** `bot` snapshot on conversation creation; guidance composition in all adapters; New thread **Talk to** picker; avatar component and row integration; Settings/Workspace bots surfaces; bot editor and info panel (without memory).
3. **Memory.** SQLite store, Nora tool server with `remember`/`recall`, per-run digest, adapter injection with capability gating, memory list in the info panel and editor.
4. **Bot-to-bot.** `ask_bot`/`list_bots`, hop and cycle limits, attributed inline cards, @mention asks in ordinary threads.
5. **Group chats.** Group descriptor, member child threads, router, sequential speaker queue, writer control, stacked avatars and group timeline projection.

## Acceptance contract

- Global, shared and private workspace bots resolve correctly, including override order, hide, duplicate names, invalid files and moving a bot between shared and private without losing threads or memory.
- Creating a thread with a bot snapshots its instructions and binding; later edits affect only new threads; resumed sessions keep saved guidance.
- Bot threads carry no role guidance; a conversation never has both a role and a bot snapshot.
- A per-thread model override is visible in the header and can be reverted to the bot's model.
- A bot never broadens permissions; its binding's permission policy applies, including when invoked by another bot.
- Memory entries are visible, editable and deletable; deleted entries are not delivered on the next run; memory never appears in the repository.
- Providers without MCP support degrade truthfully: no memory-write or ask controls, read-only digest only.
- `ask_bot` respects hop and cycle limits; every ask produces a navigable thread with its own approvals.
- Group chats reply in mention order, route unmentioned messages to zero–two members, run one member at a time and honour Stop and the writer control.
- Avatar bodies are deterministic per seed and never move; only faces animate. Avatars are readable in light and dark themes, static under reduced motion, labelled for screen readers and do not add per-row animation loops.
- Keyboard access for the chat composer and workspace choice, member picker, @mention autocomplete, bot editor and info panel.

## Decision record

Owner answers recorded on 2026-11-13. These settle product direction; they are not approval of the layouts or implementation.

| ID | Question | Decision |
| --- | --- | --- |
| B1 | Where are workspace bots stored? | **Both, chosen per bot.** Shared bots are repo files at `.nora/bots/<slug>.md`; private bots live in local settings. Private overrides shared for the same `id`. |
| B2 | How does memory get written? | **Explicit only.** Bots write through `remember`; users can add, edit and delete entries. No automatic run summaries. **Revised 2026-11-13:** the owner approved a background memory review (on by default, off in Settings → Threads) that adds, updates and forgets notes but never changes notes the user wrote. |
| B3 | Can group chats span workspaces? | **No, one workspace.** Members come from that workspace's effective catalog. |
| B4 | Can a thread override the bot's model? | **Yes, explicitly**, shown as "Ada on Sonnet (override)" and revertible. |
| B5 | Does the user's role guidance apply in bot threads? | **No.** Bot threads use only the bot's instructions; `role` is null when `bot` is set. |
| B6 | Maximum group size? | **6 bots.** |
| B7 | Does Nora's default assistant get a blob avatar? | **No.** Plain threads keep Nora branding and status icons. |
| N1 | How does the Nora assistant bot relate to default threads? | **They are the same.** Nora is listed first in Bots mode and every bot-less thread gets Nora's tools. |
| N2 | Does `create_bot` ask before saving? | **No, it saves directly.** The result says what was created; the user edits or deletes it in Bots. |
| B8 | How do bot conversations look? | **Like a messaging app (2026-11-14).** Direct and group chats show only messages; the work happens in work threads linked from each reply. |
| B9 | How many work threads sit behind a direct chat? | **A new one per task**, chosen by a router; follow-ups continue their task's thread. |
| B10 | What happens to the Talk to picker? | **Replaced by direct chats.** Clicking a bot opens its one chat; existing bot threads stay readable. |
| B11 | Where does a direct chat live? | **One per bot, working in any workspace** the bot is available in; approvals show inline as chat cards. |
