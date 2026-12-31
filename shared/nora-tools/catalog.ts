import { z } from "zod";
import type { NoraToolsStatus } from "@shared/types/nora-tools/noraTools.types";

/** Nora's own MCP tools: one source for what the runtime is told and what Settings shows. */
/** The MCP server name runtimes see for Nora's tools. */
export const NORA_MCP_SERVER = "nora";

/** `audience` says which threads get each tool: Nora threads, bots, plain workers, or bots answering in a chat ("member"). */
export const NORA_TOOLS = {
  report_workflow_stage: {
    audience: ["nora", "bot"],
    title: "Report a workflow stage result",
    description: "Workflow stage threads only: report this stage's outcome and a concise summary using the current attempt_id from its instructions. Work stages use complete or continue; review stages use approve or changes_requested. Include optional structured JSON output for downstream conditions and actions. After a successful report, finish the turn. Nora advances only after the native turn completes successfully."
  },
  ask_bot: {
    audience: ["nora", "bot"],
    title: "Ask another bot",
    description: "Send a message to a bot (id or name from list_bots) in its own thread. Continues that bot's thread on repeat asks. "
      + "wait=notify (default) returns at once and Nora posts the bot's answer into this thread when it finishes; wait=reply blocks until the answer. "
      + "Use for @mentions or when another bot's role fits. Bots cannot ask themselves; ask chains are limited."
  },
  remember: {
    audience: ["nora", "bot", "worker"],
    title: "Remember something",
    description: "Save a short durable note that a later thread will need and could not look up: a user preference, a decision and its reason, or a non-obvious fact. "
      + "Do not save what a tool or record already shows (bots, settings, threads, tasks, tickets, code), progress or completed work, or secrets. "
      + "Use scope \"workspace\" (default) for anything about one project or customer; use scope \"bot\" only for user-wide preferences or facts that apply across workspaces. "
      + "Pass memory_id to correct, merge, or re-scope a note; if a note is stale and no longer needed, forget it instead of rewriting it."
  },
  recall: {
    audience: ["nora", "bot", "worker"],
    title: "Search your notes",
    description: "Search notes saved with remember (this workspace and everywhere), best match first, with ids. Empty query lists newest notes."
  },
  forget: {
    audience: ["nora", "bot", "worker"],
    title: "Forget a note",
    description: "Delete one of your notes by id when it is wrong, out of date, or merged. User-written notes can only be changed by the user."
  },
  request_secret: {
    audience: ["nora", "bot", "worker"],
    title: "Ask for a secret",
    description: "Ask for a password, API key or token via Nora's secure dialog (never chat). Name it like an env var (GITHUB_TOKEN). "
      + "Check list_secrets first; a saved name is replaced."
  },
  list_secrets: {
    audience: ["nora", "bot", "worker"],
    title: "List saved secrets",
    description: "List secrets for this workspace and everywhere (name, purpose, scope). Values are never returned."
  },
  run_with_secrets: {
    audience: ["nora", "bot", "worker"],
    title: "Run a command with secrets",
    description: "Run a shell command in the workspace with saved secrets as env vars (user approves first). Reference as \"$NAME\" only; never print secrets. Long commands stream progress and return a job_id if still running after wait_seconds (use wait_secret_command / stop_secret_command). Use normal tools when no secret is needed."
  },
  wait_secret_command: {
    audience: ["nora", "bot", "worker"],
    title: "Wait for a secret command",
    description: "Wait for a running run_with_secrets job by job_id, streaming redacted progress and returning the latest output or final exit status."
  },
  stop_secret_command: {
    audience: ["nora", "bot", "worker"],
    title: "Stop a secret command",
    description: "Stop a running run_with_secrets job by job_id and return any final redacted output."
  },
  delete_secret: {
    audience: ["nora", "bot", "worker"],
    title: "Delete a saved secret",
    description: "Delete a saved secret by name and scope (from list_secrets) when the user asks or it is invalid."
  },
  ask_user: {
    audience: ["member"],
    title: "Ask a question in chat",
    description: "Show selectable options in the user's chat and wait for their answer. Use for question mode and clarification with choices. Never request passwords, keys or other secrets."
  },
  report_activity: {
    audience: ["member"],
    title: "Show chat progress",
    description: "Show the user a short description of your current step in the chat status line. Use before each meaningful step of longer work. "
      + "Write a brief action in the user's language, e.g. 'Reading email', 'Composing a reply' or 'Looking up train times'. "
      + "Omit names, private details, commands, tool identifiers and trailing punctuation. Skip quick answers."
  },
  chat_history: {
    audience: ["member"],
    title: "Read the chat",
    description: "Read earlier messages of the group or direct chat you are answering in, newest last. "
      + "Your prompt only carries messages since you last spoke; use this for what was said before that."
  },
  create_bot: {
    audience: ["nora"],
    title: "Create a Nora bot",
    description: "Create a bot in Nora: a named teammate with a role, standing instructions, its own model and an animated avatar. "
      + "It is saved immediately and appears in the Bots sidebar, ready to chat with. Omit provider and model to use this thread's model "
      + "(call list_models to see the alternatives). Write instructions in the second person, as guidance for the bot."
  },
  update_bot: {
    audience: ["nora"],
    title: "Update a Nora bot",
    description: "Change an existing bot's name, role, instructions, model or avatar; only the fields you pass change. "
      + "Changes apply to new threads with the bot; existing threads keep the instructions they started with. Find ids with list_bots."
  },
  list_bots: {
    audience: ["nora", "bot"],
    title: "List Nora bots",
    description: "List the bots available in this thread's workspace, with their id, role, model and where they are available."
  },
  read_bot_file: {
    audience: ["bot"],
    title: "Read a file from your bot home",
    description: "Read one of your own home files (SOUL.md, USER.md, MEMORY.md, TOOLS.md, HEARTBEAT.md, BOOTSTRAP.md) or a daily log from memory/YYYY-MM-DD.md."
  },
  write_bot_file: {
    audience: ["bot"],
    title: "Update a file in your bot home",
    description: "Create, update, or delete one of your own home files (SOUL.md, USER.md, MEMORY.md, TOOLS.md, HEARTBEAT.md, BOOTSTRAP.md). Use this to curate MEMORY.md, save user preferences in USER.md, refine SOUL.md when asked or during onboarding, and delete BOOTSTRAP.md once first-chat onboarding is done."
  },
  read_bot_skill: {
    audience: ["bot"],
    title: "Read one of your bot skills",
    description: "Load the full SKILL.md instructions for one of the skills installed in your bot home directory when a task matches that skill."
  },
  read_bot_knowledge: {
    audience: ["bot"],
    title: "Read a bot knowledge file",
    description: "Read the extracted text of a reference document attached to your knowledge/ folder (Markdown, TXT, JSON, CSV, code, or PDF)."
  },
  append_daily_log: {
    audience: ["bot"],
    title: "Append to your daily memory log",
    description: "Record a concise timestamped bullet in your memory/YYYY-MM-DD.md episodic log so later threads, routines and chats know what happened today."
  },
  list_routines: {
    audience: ["nora", "bot"],
    title: "List routines",
    description: "List scheduled routines: your own when bot_id is omitted (Nora's, or the bot you are), or a bot's (from list_bots), with each routine's id, name, schedule, timezone, whether it is active, "
      + "where runs land (chat or thread), missed-run policy, quiet HEARTBEAT_OK setting and next run time."
  },
  create_routine: {
    audience: ["nora", "bot"],
    title: "Add a routine",
    description: "Add a scheduled routine, to yourself when bot_id is omitted (Nora's own routines run as Nora, with all her tools and connectors) or to a bot (bots manage their own routines): a name, instruction for each run, schedule and where runs land. "
      + "Defaults to this thread's workspace and the machine timezone; workspace bots always run in their own workspace. "
      + "Schedules use the routine's timezone (daily/weekdays/weekly/monthly/hourly/once/custom cron, or interval). "
      + "Set quiet_when_ok true (and optionally use_heartbeat_file true) for periodic check-ins that stay silent on HEARTBEAT_OK. "
      + "Pass active false to save it paused. At most 20 routines per bot. Returns the new routine id."
  },
  update_routine: {
    audience: ["nora", "bot"],
    title: "Update a routine",
    description: "Change an existing routine by id (from list_routines; bots update only their own); only the fields you pass change. "
      + "Use it to rename, rewrite the instruction, change the schedule or timezone, move between chat and thread, "
      + "change the missed-run policy, toggle quiet_when_ok/use_heartbeat_file, or pause/resume with active. The routine stays with the same owner."
  },
  remove_routine: {
    audience: ["nora", "bot"],
    title: "Remove a routine",
    description: "Delete one of a bot's routines by id (from list_routines; bots remove only their own). Stops unfinished runs of that routine. The bot itself is unchanged."
  },
  get_settings: {
    audience: ["nora"],
    title: "Read Nora settings",
    description: "Read non-sensitive Nora preferences, including appearance, model choices, voice, thread defaults and sync. Credentials, provider environments and private configuration are excluded."
  },
  update_settings: {
    audience: ["nora"],
    title: "Change Nora settings",
    description: "Change supported non-sensitive preferences. Manage credentials in Settings, never in chat. Pass only fields to change under appearance, general, local, personalization or threads, or set syncEnabled. AI, voice and terminal defaults merge; arrays and keyed maps replace. Other settings are preserved. "
      + "Use get_settings first to see current values and list_models for provider instance IDs. Null resets model defaults. "
      + "To switch Nora’s own chat model, set personalization.noraChatModel to {kind, instanceId, model} from list_models. Verify the returned value before confirming. The next direct message uses it, including on existing tasks. The current reply stays on its original model. "
      + "Hardware acceleration requires an app restart; thread defaults apply to subsequent runs or new threads as appropriate. Returns the same safe preferences as get_settings. Example: {appearance: {themeMode: 'dark'}}."
  },
  list_workspaces: {
    audience: ["nora", "bot"],
    title: "List Nora workspaces",
    description: "List the workspaces open in Nora, with their id, kind, folder and Git branch, and mark the one this thread belongs to."
  },
  list_terminals: {
    audience: ["nora"],
    title: "List open terminals",
    description: "List terminals open in this workspace (including the local dock). Use open_terminal then paste_terminal for the user to run commands; do not run shell via these tools."
  },
  open_terminal: {
    audience: ["nora"],
    title: "Open a terminal",
    description: "Open the local terminal dock or a new workspace terminal. Returns an id for paste_terminal. Prefer when the user should run commands themselves."
  },
  paste_terminal: {
    audience: ["nora"],
    title: "Paste into a terminal",
    description: "Paste text into an open terminal by id without pressing Enter, so the user can review and run it."
  },
  list_devices: {
    audience: ["nora", "bot"],
    title: "List the user's devices",
    description: "List the user's computers and servers that run Nora: this one and the others on their account, with id, whether each is available, and its workspaces, providers and bots. "
      + "Pass a device to list_workspaces, list_models, list_threads, read_thread or start_thread to use it."
  },
  list_models: {
    audience: ["nora", "bot"],
    title: "List providers and models",
    description: "List the installed providers (such as claude and codex), their models and whether they enforce read-only worker commands."
  },
  list_threads: {
    audience: ["nora", "bot", "worker"],
    title: "List Nora threads",
    description: "List threads in this workspace (or every workspace), newest first, with id, title, bot, status and last activity. "
      + "A bot sees its own threads and the workers it started. Settled threads are left out unless you ask for them."
  },
  read_thread: {
    audience: ["nora", "bot", "worker"],
    title: "Read a Nora thread",
    description: "Read the latest messages of another thread by id (from list_threads): what was asked and the final answers, without tool output."
  },
  start_thread: {
    audience: ["nora", "bot"],
    title: "Start a worker thread",
    description: "Start a background worker with a self-contained prompt and done criteria; returns its id immediately. "
      + "Works in this thread's workspace unless you pass another workspace from list_workspaces. "
      + "Defaults to your bot/model; or pass provider/model or a bot from list_bots. "
      + "Write workers in Git get an isolated worktree by default (isolation shared uses the existing checkout). "
      + "Pass a device from list_devices to run it there instead: it uses that device's files, sign-ins and default permissions, in its existing checkout. "
      + "Read workers share the checkout under the provider's read-only sandbox. Collect reports with wait_for_threads."
  },
  message_thread: {
    audience: ["nora", "bot"],
    title: "Message a worker thread",
    description: "Send a follow-up to one of this thread's workers by id (from start_thread) and return at once. Collect the answer with wait_for_threads."
  },
  wait_for_threads: {
    audience: ["nora", "bot"],
    title: "Wait for worker threads",
    description: "Wait until workers (by id, or all when omitted) finish; returns status and final report. "
      + "Default waits for all; mode any returns on the first. Returns early on approval/input needs or after timeout_minutes (max 15)."
  },
  list_tasks: {
    audience: ["nora", "bot", "member", "worker"],
    title: "List workspace tasks",
    description: "List this workspace's tasks (id, path, title, column) with a Markdown link that opens each in Nora. Include those links when referring the user to tasks."
  },
  create_task: {
    audience: ["nora", "bot", "member", "worker"],
    title: "Create a workspace task",
    description: "Add a task to the board (Markdown under .nora/tasks). When it tracks an item in another system, pass source_system with external_id and source_url so Nora records its origin and skips duplicates. Always include the returned Markdown task link in your reply to the user."
  },
  read_task: {
    audience: ["nora", "bot", "member", "worker"],
    title: "Read a workspace task",
    description: "Read a task's details, status and open-in-Nora link by id from list_tasks or a handoff."
  },
  start_task: {
    audience: ["nora", "bot", "member", "worker"],
    title: "Start a workspace task",
    description: "Start or reopen a task by id (incomplete, In Progress). Safe to retry."
  },
  finish_task: {
    audience: ["nora", "bot", "member", "worker"],
    title: "Finish a workspace task",
    description: "Mark a task complete by id and move it to Done after its criteria are satisfied. Safe to retry."
  },
  move_task: {
    audience: ["nora", "bot", "member", "worker"],
    title: "Move a workspace task",
    description: "Move a task to another column by path (from list_tasks) and column id or title."
  },
  list_task_import_sources: {
    audience: ["nora"],
    title: "List task import sources",
    description: "List this workspace's repeatable connector task import sources (direct MCP tool calls that sync new tasks without an LLM)."
  },
  save_task_import_source: {
    audience: ["nora"],
    title: "Save a repeatable task import source",
    description: "Create or update a repeatable task import source that directly calls a connector MCP tool, extracts tasks with a JSONata select expression, creates tasks for new items, updates the title, due date, link and closed state of tasks already tracking an item (a deleted task is re-imported on the next sync), and optionally syncs on an interval without an LLM."
  },
  run_task_import_source: {
    audience: ["nora"],
    title: "Run a task import source",
    description: "Run a saved task import source immediately via direct MCP call (no LLM) and report how many new tasks were imported."
  },
  remove_task_import_source: {
    audience: ["nora"],
    title: "Remove a task import source",
    description: "Delete a saved repeatable task import source by id (from list_task_import_sources)."
  },
  list_workflows: {
    audience: ["nora"],
    title: "List workspace workflows",
    description: "List this workspace's saved workflows (agent, condition, connector and approval stages), "
      + "with each one's id, agents, limits, trigger (and whether it is enabled) and latest run."
  },
  create_workflow: {
    audience: ["nora"],
    title: "Create a workspace workflow",
    description: "Save a reusable workflow in this workspace: ordered agent, condition, connector-action and approval stages, "
      + "repeating until every work stage completes and every review approves, or a limit is reached. Each agent stage runs in its own persistent thread. Agents are installed provider kinds or instance ids such as claude or codex (omit to use this thread's provider); "
      + "omit model to use the runtime default. Use reworkStageId to return to an earlier work stage; omit it to return to stage 1. Write instructions in the second person. "
      + "Optionally set trigger (manual, schedule, connector-poll or workflow-finished) so it starts by itself; automatic triggers start paused until trigger_enabled is true, which you should only set when the user asked. "
      + "It appears in the Workflows tool at once; start it with run_workflow."
  },
  update_workflow: {
    audience: ["nora"],
    title: "Update a workspace workflow",
    description: "Change a saved workflow's name, description, stages, limits, trigger or trigger_enabled by id (from list_workflows); only the fields you pass change. "
      + "Stages, when passed, replace the complete ordered list; at least one is required. Runs already started keep the version they started with."
  },
  run_workflow: {
    audience: ["nora"],
    title: "Run a workspace workflow",
    description: "Start a saved workflow on a goal: an objective, a task from list_tasks, or both. It runs in the background in a new managed worktree "
      + "(or the project folder when the workspace is not a Git repository), even when another workspace is selected. "
      + "Returns the run id; check progress with read_workflow_run. Only start a run when the user asked for it."
  },
  read_workflow_run: {
    audience: ["nora"],
    title: "Read a workflow run",
    description: "Read a workflow run's status, iteration, where it runs, each role's latest outcome and summary, and its recent events, by run id."
  },
  control_workflow_run: {
    audience: ["nora"],
    title: "Pause, resume or cancel a workflow run",
    description: "Pause a running workflow run (it stops after the current agent turn), resume a paused one, or cancel it for good, by run id. "
      + "Its worktree and changes are kept either way."
  },
  app_builder_guide: {
    audience: ["nora"],
    title: "How to build a Nora app",
    description: "Read the guide for building apps: dashboards and mini apps over the user's connectors that live in Nora's Apps section. "
      + "It lists every UI component and action an app may use and how sources, select expressions and actions fit together. Read it before create_app or update_app."
  },
  list_connectors: {
    audience: ["nora"],
    title: "List connectors",
    description: "List the user's connectors (id, status, whether on, tool count, why one is not connected) and the gallery services they could add, with what each does. "
      + "Check this before adding one, and after sign-in to confirm it connected."
  },
  add_connector: {
    audience: ["nora"],
    title: "Add a connector",
    description: "Add a connector from the gallery (gallery_id from list_connectors) or any server's own https URL (name and url); it signs in with the server's OAuth. "
      + "For gallery setup in chat, offer the Connect card instead of calling this tool. Otherwise follow with sign_in_connector. Custom OAuth clients and API keys require the Add connector form."
  },
  sign_in_connector: {
    audience: ["nora"],
    title: "Sign in to a connector",
    description: "Request connector sign-in and wait for completion. In chat the user must choose Authorize on the card before the browser opens. "
      + "Returns the connector's status afterwards; its tools reach new turns once it is connected."
  },
  update_connector: {
    audience: ["nora"],
    title: "Turn a connector on or off, or re-check it",
    description: "Turn a connector on or off with enabled, or omit enabled to reconnect and re-read its status and tools."
  },
  remove_connector: {
    audience: ["nora"],
    title: "Remove a connector",
    description: "Remove a connector and its saved sign-in. Do this only when the user asks; apps and bots that use it lose access."
  },
  list_connector_tools: {
    audience: ["nora"],
    title: "List connector tools for apps",
    description: "List the connectors an app built from this thread may use, with each tool's name, description and input schema. Pass connector_id to see one connector's tools in full."
  },
  sample_connector_tool: {
    audience: ["nora"],
    title: "Sample a connector tool for an app source",
    description: "Call a connector tool once with the arguments an app source would use and see what it returns, shaped exactly as a source's select expression sees it. "
      + "Nora keeps the result as that source's sample, so create_app and update_app can check the expression against real data. Keep results small with limits or filters."
  },
  sample_file: {
    audience: ["nora"],
    title: "Sample a file for an app source",
    description: "Read a CSV, TSV or JSON file on this computer the way an app source will see it (CSV and TSV as one object per row, headed by the first line) and keep the result as that source's sample. "
      + "Paths are absolute or start with ~. The app re-reads the file whenever it changes."
  },
  create_app: {
    audience: ["nora"],
    title: "Create a Nora app",
    description: "Save a new app from a complete spec: its sources (connector tool calls with a select expression), its actions and its UI. "
      + "Every source must have been sampled first. Returns the app's id, or every problem found so you can fix them in one pass. The app appears in Apps at once."
  },
  update_app: {
    audience: ["nora"],
    title: "Update a Nora app",
    description: "Replace an app's spec with a new complete version and describe the change in one line; the previous version is kept and can be restored. "
      + "Start from the app's current spec (the one you last saved in this thread, or read_app when you have not seen it) and change only what the user asked for. "
      + "Pass that spec's version as base_version; if the app has changed since, the save is refused so nothing is overwritten."
  },
  read_app: {
    audience: ["nora"],
    title: "Read a Nora app",
    description: "Read an app's current spec, version and the state of each source (loaded, failing, or waiting on a sign-in), by id."
  },
  browser_list_pages: {
    audience: ["nora", "bot", "worker"],
    title: "List open browser pages",
    description: "List Nora's open browser tabs and agent-managed offscreen pages with their page_id, kind (tab or offscreen), title and URL."
  },
  browser_open: {
    audience: ["nora", "bot", "worker"],
    title: "Open a browser page",
    description: "Open an http://, https://, or about:blank URL in a visible Nora browser tab (falling back to offscreen only when no window is open) managed by Electron CDP and return its page_id."
  },
  browser_navigate: {
    audience: ["nora", "bot", "worker"],
    title: "Navigate a browser page",
    description: "Navigate an open browser tab or offscreen page (by page_id) to a new URL and wait for it to finish loading."
  },
  browser_snapshot: {
    audience: ["nora", "bot", "worker"],
    title: "Inspect browser accessibility tree",
    description: "Return a compact accessibility tree of the page with interactive element refs (@e1, @e2, ...) that can be passed to browser_click and browser_fill."
  },
  browser_click: {
    audience: ["nora", "bot", "worker"],
    title: "Click an element in a browser page",
    description: "Click a browser element by @eN ref (from browser_snapshot), CSS selector, or x/y viewport coordinates."
  },
  browser_fill: {
    audience: ["nora", "bot", "worker"],
    title: "Fill a browser input",
    description: "Focus an input by @eN ref (from browser_snapshot) or CSS selector, replace its text, and optionally press Enter."
  },
  browser_press: {
    audience: ["nora", "bot", "worker"],
    title: "Press a key in a browser page",
    description: "Send a keyboard key press (with optional modifiers like Control, Meta, Shift, Alt) to a browser page."
  },
  browser_evaluate: {
    audience: ["nora", "bot", "worker"],
    title: "Evaluate JavaScript in a browser page",
    description: "Evaluate a JavaScript expression in the page's main world and return its serialized value."
  },
  browser_screenshot: {
    audience: ["nora", "bot", "worker"],
    title: "Screenshot a browser page",
    description: "Capture a PNG screenshot of the browser page viewport (or full page) via Electron CDP."
  },
  browser_console: {
    audience: ["nora", "bot", "worker"],
    title: "Read browser console logs",
    description: "Return recent console messages and errors recorded on a browser page."
  },
  browser_close: {
    audience: ["nora", "bot", "worker"],
    title: "Close an agent-opened browser page",
    description: "Close a visible browser tab or offscreen page opened via browser_open. User-opened tabs cannot be closed."
  },
  browser_pause_for_user: {
    audience: ["nora", "bot", "worker"],
    title: "Pause browser session for user input",
    description: "Pause the current browser session for user help. Use mode=\"control\" (default) to expand the live interactive browser for sign-in, 2FA, CAPTCHA or manual clicks; use mode=\"input\" (with optional ref/selector, submit, and secret: true) to show an in-thread input card that injects the user's text directly into the browser field without exposing the value to the model."
  },
  desktop_list_windows: {
    audience: ["nora", "bot"],
    title: "List desktop windows",
    description: "List open OS desktop windows (window_id, app name, title) when Computer Use is enabled in Settings. Returns metadata only."
  },
  desktop_window_state: {
    audience: ["nora", "bot"],
    title: "Inspect an authorized desktop window",
    description: "Read the accessibility tree (and optional screenshot) of a desktop window. Prompts the user for per-window authorization if not yet approved."
  },
  desktop_click: {
    audience: ["nora", "bot"],
    title: "Click in an authorized desktop window",
    description: "Click an element (by element_token from desktop_window_state or x/y coordinates) in a desktop window. Requires per-window authorization."
  },
  desktop_type: {
    audience: ["nora", "bot"],
    title: "Type text into an authorized desktop window",
    description: "Type text into a desktop window (optionally targeting an element_token and submitting). Requires per-window authorization."
  },
  desktop_press_key: {
    audience: ["nora", "bot"],
    title: "Press a key in an authorized desktop window",
    description: "Send a key press (with optional modifiers) to an authorized desktop window."
  },
  desktop_scroll: {
    audience: ["nora", "bot"],
    title: "Scroll an authorized desktop window",
    description: "Scroll horizontally or vertically in an authorized desktop window."
  },
  obsidian_list_vaults: {
    audience: ["nora", "bot", "worker"],
    title: "List connected Obsidian vaults",
    description: "List connected Obsidian vaults and show the current workspace's linked vault, default project folder, and any pinned notes."
  },
  obsidian_list_notes: {
    audience: ["nora", "bot", "worker"],
    title: "List notes in an Obsidian vault",
    description: "List Markdown notes in a connected Obsidian vault (defaults to the current workspace's linked folder if configured; pass folder=\"\" to list the entire vault)."
  },
  obsidian_search: {
    audience: ["nora", "bot", "worker"],
    title: "Search notes in an Obsidian vault",
    description: "Search Obsidian notes by title, #tag, YAML frontmatter, or body text (defaults to the current workspace's linked folder; pass folder=\"\" for the full vault)."
  },
  obsidian_read_note: {
    audience: ["nora", "bot", "worker"],
    title: "Read an Obsidian note",
    description: "Read a note's Markdown content, parsed YAML frontmatter, outgoing [[wikilinks]], #tags, and obsidian:// deep link."
  },
  obsidian_write_note: {
    audience: ["nora", "bot", "worker"],
    title: "Create or update an Obsidian note",
    description: "Create or update a Markdown note anywhere in a connected Obsidian vault, with optional YAML frontmatter merge."
  },
  obsidian_append_note: {
    audience: ["nora", "bot", "worker"],
    title: "Append to an Obsidian note",
    description: "Append Markdown content to the end of an Obsidian note or directly under a specific ## Heading (creates the note or heading if missing)."
  }
} as const;

export const noraToolsStatusSchema = z.object({
  /** Running once the first Nora thread has started its loopback server this session. */
  status: z.enum(["idle", "running"]),
  tools: z.array(z.object({ name: z.string().min(1), description: z.string(), audience: z.array(z.enum(["nora", "bot", "worker", "member"])) }).strict())
}).strict();

export function noraToolsStatus(status: NoraToolsStatus["status"]): NoraToolsStatus {
  return { status, tools: Object.entries(NORA_TOOLS).map(([name, tool]) => ({ name, description: tool.description, audience: [...tool.audience] })) };
}
