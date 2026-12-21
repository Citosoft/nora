# Role-aware onboarding and workspaces

Status: role flow and mappings approved on 2026-11-09; implementation is in progress. D44 retains Nora’s existing UI as the base and supersedes the separate replacement-shell presentation. This extends the [approved development interface](ui-specification.md), using the same native execution engine and shell.

## Confirmed behavior

- First launch asks the user's role. It shapes tools, defaults, assistant guidance and suggested workflows.
- Offer Developer, Designer, Product & project management, Writing & content, Research & analysis, Business & operations, General, and **Describe my role**.
- Use an app default with workspace overrides. When no folder is selected, automatically create a **Personal workspace**.
- Role changes apply to **new conversations only**. Existing conversations retain their role and guidance, including subsequent instructions, queued work and resumed native sessions.
- Roles personalize the experience; they never grant permissions or enable unsupported provider capabilities.

## Approved first-launch behavior

1. Show “What kind of work do you do?” with the eight choices. Single selection; General provides an explicit broad starting point. Custom reveals a labeled role description, limited to 500 characters. No model call is needed to classify it.
2. Selecting a role previews the Home layout, three starter tasks and the guidance for new chats. Continue records the app default and opens Personal. No repository or provider sign-in is required to reach the workspace.
3. Work roles offer a choice of Claude or ChatGPT. Nora reuses the local installation and account when available. Otherwise it downloads and verifies the software and starts browser sign-in. It checks the available models before saving the selected provider and model for new chats. Setup never sends a test message.
4. Skip for now opens Home without requiring an account. An in-progress download may finish in the background. Resume in Settings → Providers or use the shortcut on Work Home when no provider is installed.
5. Personal opens Home with role-specific starters and the ordinary composer. Preserve entered text when readiness blocks sending. Starter selection fills an editable draft.

The title bar and Settings → General → Work role open the same picker. Choosing a different app role opens Home and keeps open tabs. Developer and Designer use the project layout. Other roles use Work Home. Without a role Nora uses the project layout. Workspace overrides guide local conversations without changing the app layout.

## Approved mappings

Work Home starts with Workflows, Tasks and Knowledge pinned. Project Home uses the role’s project tools. Saved pins take precedence within each layout. Changing roles keeps the provider, model, permissions and paid services unchanged.

| Role | Home | Example starter |
| --- | --- | --- |
| Developer | Project | Investigate a bug |
| Designer | Project | Shape a design brief |
| Product & project management | Work | Plan a milestone |
| Writing & content | Work | Draft from notes |
| Research & analysis | Work | Build an evidence brief |
| Business & operations | Work | Document a process |
| General | Work | Plan my day |
| Describe my role | Work | Prepare a handover |

Each profile in `shared/personalization/profiles.ts` supplies three editable prompts and the guidance for new conversations.

Only show tools/starters supported by the installed app and effective provider. Browser tabs do not imply assistant web-search capability. Files do not imply attachment ingestion; native adapters currently do not advertise attachments. Designer and writer roles do not promise image generation or formatted document export. Unsupported functions must not become decorative controls.

## General workspaces and files

Use **Workspaces** as the common sidebar label, retaining project/repository concepts where useful inside development workspaces. All agents, mixed tabs, saved grids and shared execution behavior remain as specified. Role and workspace kind are independent: developers can use Personal; writers can work in repositories.

Personal needs a real app-managed local directory registered by the trusted main process, so users can start without choosing a folder while native execution still has an authorized working directory. Workspace creation is idempotent per application profile. If directory creation fails, keep the draft and show a retryable error; never submit against an arbitrary working directory. A user can also add an existing plain folder or repository. Adding one creates/selects another workspace; it does not move Personal files or rebind existing conversations implicitly. Expose Personal's storage location and Open folder in workspace settings.

Show workspace and environment in the conversation header. Show branch and Git review controls only when the workspace has that capability. Plain folders use Files with ordinary file opening/editing and available previews; an empty state says “Files created here will appear in this workspace.” Outputs stay with their owning workspace and execution host. SSH workspaces remain remote-owned with no local execution fallback.

General file/artifact review needs a separate capability from Git inspection. The existing Git checkpoints do not establish general-folder change attribution, document previews, exports or agent authorship. Until general review exists, show file browsing and truthful unavailable review states. Never substitute a fake clean badge or successful validation claim.

## State and inheritance

Store app personalization in the existing local settings system and workspace overrides against stable workspace IDs; this proposal adds no cloud synchronization. One role definition supplies UI defaults and assistant guidance rather than separate competing maps.

Resolve workspace override → app default when a draft is created. Before first submission, show the current effective role; refresh an untouched draft after settings changes, but preserve user-entered text and explicit choices. On durable conversation creation, save the role ID, custom description if present, and guidance revision/content as a conversation snapshot. All future turns use that snapshot. Do not inject changed global guidance into a resumed provider session. UI pins may follow current workspace preferences, but existing conversation guidance remains visible and unchanged.

Forking/new conversations inherit current workspace settings and preview their role before submission. A restored existing conversation uses its saved snapshot. Migrated conversations without a role retain their legacy guidance; do not retroactively assign one. Implement schema upgrades and handoff semantics with the complete migration/cutover, not a second execution path.

## Returning users

Ask once on first v3 launch. Do not infer a role from repository presence. Keep history, provider choices, permissions, pins, saved layouts and workspace preferences. Apply role defaults only to unset preferences and new conversations. The existing migration must complete safely before creating Personal; retries must not produce duplicate workspaces or discard a partially entered selection.

## Acceptance contract

- First-run selection, custom validation, General, reload/restart persistence and provider-unready draft preservation work without a repository.
- Personal creation is idempotent and handles denied/unavailable storage without native submission or lost input.
- Every preset supplies starters and guidance. The layout determines which tools are visible.
- App inheritance and workspace overrides are independent of Git capability and environment; role never broadens permissions or silently changes provider/model.
- Changing either default leaves existing conversations, subsequent turns, running/queued work and resumed sessions on their saved guidance; new conversations adopt the new effective role.
- Migrated history and explicit user preferences survive; missing historical role snapshots do not invent past guidance.
- General-folder review remains explicitly unavailable until implemented; Git evidence retains its scope and attribution limitations.
- Keyboard selection, labeled custom input, focus after Continue/back, IME-safe composer, narrow windows, light/dark themes and screen-reader status receive UI acceptance.

## Implementation boundary

The title bar and General settings share `WorkRoleDialog`. `effectiveExperience` derives the layout from the app role. Workspace overrides resolve independently in `effectiveRole`. The execution host snapshots the role on conversation creation.
