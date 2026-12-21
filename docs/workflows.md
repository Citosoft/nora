# Workflows

A workflow defines an ordered list of stages for completing a goal. Add as many stages as the process needs, and move them up or down in the workflow designer. Stages collapse to compact summaries showing their name, assignee, and type; opening or adding a stage closes the previous editor. Existing workflows start with their stages collapsed. Each run uses the same working directory and passes earlier stage summaries to later stages.

For example:

1. **Implementation** — Nora using Claude, with instructions to implement the goal.
2. **Code review** — a saved review bot, checking correctness and regressions.
3. **QA** — a saved QA bot, running tests and reporting results.
4. **Documentation** — an agent updating documentation after verification.

Each stage has a name, a stable ID and a type.

- **Work** stages can implement, test, or change files. They report completion or that further work is needed.
- **Review** stages inspect without editing and approve or request changes. Choose this type for QA that should act as an approval gate.

- **Condition** evaluates a JSONata expression that must return a boolean. Each branch jumps to a later stage or finishes the workflow. Execution continues in order from the destination.
- **Connector action** calls a tool using workspace connector permissions, without an agent. Bot-only connectors cannot be used.
- **Approval** asks you in your Inbox or routes a request to an organisation member or role. Personal requests expire after 24 hours by default. Expiry pauses the run unless you explicitly select rejection, cancellation or automatic approval. Rejection requests rework.

Every agent stage runs in its own persistent thread. Workflow threads and their child threads stay out of the normal thread list. Open them from the workflow monitor, which also shows approvals and questions and lets you respond without leaving the workflow. Assign an installed thread provider and model directly, or choose a saved bot available in the workspace. Bot stages use that bot's current instructions and model when a run starts; those settings are frozen for the run. Work stages use the normal thread runtime, including bot memory and configured connectors. Review stages enforce read-only access: Claude exposes inspection tools only; Codex uses its read-only sandbox. Other providers can perform work stages but cannot currently act as reviewers. A missing bot must be replaced before starting a run.

Stages execute in order along the chosen branch. If a work stage needs further work or a reviewer requests changes, downstream stages do not run: the workflow immediately starts a new pass at the configured rework destination with the previous pass's feedback. The default destination is stage 1. Choose an earlier work stage (or the same stage for work); accepted results before that destination are retained. For example, a rejected code review returns to implementation, and QA only starts after the review approves. The run completes when the chosen path finishes successfully. Iteration, total runtime, and per-stage time limits bound execution. Pausing preserves completed stages, and resuming retries the unfinished stage. If a connector call was interrupted or its result is uncertain, verify its effects before starting a new run. Nora blocks automatic replay. Rework can repeat earlier actions, so put irreversible actions after the final approval.

Existing writer-and-reviewer workflows and run history load as ordered stages automatically. Nora's workflow tools use the same stage model: `create_workflow` requires a nonempty `stages` array; `update_workflow` replaces that array when supplied. Each agent entry has optional stable `id`, `name`, `kind` (`writer` for work or `reviewer` for review), `instructions`, and optional `agent` (provider kind or instance id), `model`, `botId` from `list_bots`, and `reworkStageId` pointing to an earlier work stage’s id.

## When should this run?

Every workflow has a trigger, chosen in the designer under "When should this run?" or through the `trigger` and `trigger_enabled` fields of `create_workflow` and `update_workflow`. Existing workflows are manual.

- **Manual** (default): runs only when someone starts it, in the designer or with `run_workflow`.
- **On a schedule**: runs on the same schedule shapes routines use (hourly, daily, weekdays, weekly, monthly, interval, once, custom cron), read in an IANA timezone. The minimum interval is the routine minimum.
- **When a connector finds something new**: checks a connector tool directly every `pollMinutes` and starts a run when items are new or changed. The connector is a local one.
- **When another workflow finishes**: starts a run after a different workflow in the same workspace finishes, either only when it completed or after any outcome. A workflow cannot wait for itself.

Automatic triggers start paused. Setting one up saves it, and nothing runs until the owner turns it on with the enable switch (or `trigger_enabled: true`). Manual workflows have nothing to enable. Changing an existing trigger to a different kind pauses it again; editing a workflow's other fields leaves the switch as it was.

For a schedule, the missed-run policy decides what happens to occurrences that came due while Nora was closed: `skip` drops them, `run-once` runs the newest one when Nora starts.

Automatic runs have no person to choose where they run, so headless runs use the same placement as the Nora tool's `run_workflow`: a new managed worktree when the workspace supports it, otherwise the project folder. Nora must be running, but the workspace does not need to be selected. Registered local and mounted workspaces are supported. Direct SSH workspaces are unavailable.

Workflows shared through an organisation library keep `manual` and `schedule` triggers, but installing one always leaves its trigger paused so the installer must turn it on. Connector and workflow-finished triggers name local ids, so they are shared as manual.

## Run data and branching

The manual trigger supplies `trigger.objective`. Scheduled runs supply `trigger.scheduledAt`. Connector polls supply `connectorId`, `tool`, `count` and up to 12 changed `items` under `trigger`. Chained runs supply the source workflow ID, run ID, status, objective and final output. Every trigger includes `trigger.kind`.

Each executed step exposes `steps.<id>.output`. Agent threads can report JSON in the optional `output` field of `report_workflow_stage`. Without it, later steps get the summary. Connector actions return structured tool content or parsed text. Conditions return a boolean.

For example, after an agent with ID `classify` reports `{"urgent":true}`, these entries in the Nora tool's stages array send urgent issues to a connector and finish other runs immediately.

```json
[
  {"id":"route","kind":"condition","name":"Urgent?","expression":"steps.classify.output.urgent","whenTrue":"notify","whenFalse":null},
  {"id":"notify","kind":"connector-action","name":"Send notice","connectorId":"team","toolName":"send","arguments":{"text":"Urgent issue","urgent":"{{steps.classify.output.urgent}}"}}
]
```

Use JSONata backticks for IDs containing hyphens, for example ``steps.`stage-123`.output.urgent``. In action arguments or approval messages use double braces around a dotted path. A reference occupying an entire argument preserves its JSON type. Missing references pause the workflow. Trigger input and individual outputs are limited to 64,000 JSON characters.

For a personal approval use `kind: "approval"`, a name, instructions and `approval: {"approver":{"kind":"me"},"channels":["desktop","phone"],"expiresInHours":24,"onTimeout":"cancel"}`. Phone alerts require a linked computer, a compatible mobile build, the updated push worker and enabled notifications. Decisions apply only to a still-pending request on the linked computer.

## Stage results

Nora creates the stage threads through its execution host and reuses them for rework. Each attempt includes a fresh `attempt_id` in the stage’s instructions. The agent calls the `report_workflow_stage` MCP tool with that id, its `outcome`, and a `summary`. Work stages report `complete` or `continue`; reviewers report `approve` or `changes_requested`.

The MCP endpoint identifies the calling thread. Nora checks that the report belongs to the active workflow, stage, and attempt. A report alone does not advance the workflow: the native thread turn must also complete successfully. Failed turns and missing reports pause the run. Text tags in assistant messages have no execution effect.

Review threads receive only the stage-report MCP capability plus native inspection tools. Work threads receive their normal Nora tools and configured connectors. Approvals and questions from stages or delegated bots appear in the workflow monitor; workflow-owned threads are hidden from ordinary thread navigation and reference pickers.

## Templates

A workspace with no workflows shows an animated example flow and built-in templates, recommended first for the workspace's role (the first four, with "All templates" opening the full catalog). Opening one starts the designer with its steps filled in on your first available agent; nothing is saved until you save. The catalog is in `shared/workflows/templates/` (`developer.ts` and `work.ts`, grouped by `groupWorkflowTemplates`). Templates use manual triggers and agent or personal-approval steps only, so they work without connectors.

Each workflow has an optional goal prompt (`goalHint`, up to 300 characters). Templates set one, and the run screen shows it as the placeholder of the goal box, next to the list of steps that will receive the goal. Nora tools set it with `goal_hint`, and it is shared with library items only when it is not empty.

A workflow that repeats one job can set a **default goal** (`defaultGoal`, up to 4,000 characters) instead. Manual runs open with it prefilled, with a "Start now" shortcut on the goal step; scheduled, connector and follow-up runs begin with it, followed by a note on what started the run (`automaticRunObjective` in `main/loops/triggerObjective.ts`). Without one, automatic runs get only that note as their goal. `goal_hint` and `default_goal` are the matching Nora tool fields.

The page lives in `renderer/components/app/panels/workspace-tools/workflows/empty-state/`. The example flow's layout and copy are in `logic/workflow-flow/`; `useFlowStep` steps through it and `useFitScale` shrinks it to narrow windows. Its line effects are the `.wf-*` rules at the end of `renderer/styles.css`, and all motion stops under `prefers-reduced-motion`.
