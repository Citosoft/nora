# AGENTS.md

This file defines the engineering rules for working in this repository. Follow these rules for every change unless a task explicitly says otherwise.

## Core Principles

- Keep the codebase DRY. Do not duplicate logic, UI patterns, parsing, data shaping, or API glue when a reusable abstraction is the better fit.
- Prefer small, composable units over monolithic files, components, hooks, utilities, or services.
- Choose the most elegant solution, not the quickest patch. Favor designs that reduce complexity instead of moving it around.
- Future-proof changes when it is reasonable to do so. Use adaptors, interfaces, shared contracts, and provider abstractions where they clarify boundaries and make later extensions cheaper.
- Preserve strong separation of concerns across `main`, `renderer`, and `shared`.

## Refactors

- **Finish refactors in full in the same change.** Do not migrate part of a pattern and defer the rest to a later pass. Partial refactors leave the repo in an inconsistent state (mixed APIs, duplicate sources of truth, and unclear conventions) and make reviews and debugging harder.
- **No “phase 2” split across the codebase.** If the work is too large for one deliverable, split at the *task or PR* level with a clear boundary—not by leaving some modules on the old pattern and some on the new one until someone follows up.
- **Exit criteria:** when you start a structural refactor, complete it through call sites, types, tests, and any related docs in that change. The result should typecheck, the tests covering the refactored code should pass, and there should be no temporary dual paths or shims you intend to remove “soon.”

## TypeScript Rules

- Use strict types everywhere.
- Never use `any`.
- Only use `unknown` at true untyped external boundaries, and narrow it immediately. Never use it as a shortcut around proper type design.
- Prefer explicit domain types over loosely typed objects.
- Put shared contracts in `shared/` when they cross the Electron boundary.
- Declare named types and interfaces in dedicated `*.types.ts` files under layer- or domain-level `types/` directories. Do not place type files next to implementation files. Implementation files should import types instead of declaring them inline or mid-file.
- Narrow unions intentionally and exhaustively. Prefer discriminated unions for stateful UI and provider-specific data.
- Do not silence type errors with casts unless the cast is truly justified and the boundary is well understood.

## Architecture

- Keep Electron boundaries clean:
  - `main/` owns system access, process orchestration, filesystem, network calls, and provider integrations.
  - `renderer/` owns presentation, local interaction state, and view composition.
  - `shared/` owns stable data contracts and shared domain types.
- Keep IPC APIs narrow, typed, and intention-revealing. Do not leak raw provider payloads into the renderer.
- Normalize external APIs behind adaptors before they reach the UI.
- When integrating third-party systems, design for multiple providers from the start if the domain naturally calls for it.
- Avoid one-off special cases embedded in generic flows. If behavior differs by provider or mode, isolate that behind an abstraction.

### Main process guardrails (`main/`)

- Treat `main/main.ts` as a composition/bootstrap entrypoint, not a long-term home for domain logic.
- New `ipcMain.handle` registrations MUST be added in grouped `main/ipc/register*Ipc.ts` modules by domain; `registerIpc()` should only wire those modules.
- Do not register the same IPC channel in multiple places. Every channel must have one clear owner module.
- Move reusable main-process helper logic into `main/helpers/` (for example startup, window lifecycle, state broadcast, picker/notification flows, validation, runtime assets) instead of expanding `main.ts`.
- Keep mutable runtime state close to the owning helper/service/coordinator. Avoid adding new cross-cutting mutable globals in `main.ts`.
- Keep dependency wiring explicit: helper/controller modules should accept narrow injected deps (callbacks/services/config) rather than importing broad app singletons.
- If touching a large file in `main/`, prefer extraction in the same change when practical rather than adding new inline blocks.

## React and UI

- Keep components focused and small. If a component is doing too much, split view structure, state handling, and data transformation apart.
- Move non-trivial transformation logic out of components into typed helpers or hooks.
- Do not let `renderer/App.tsx` accumulate repeated workflow orchestration. If a launch, handoff, persistence, or coordination sequence is reused across features, extract it into a dedicated helper or hook with a narrow interface.
- Reuse UI primitives and shared patterns instead of re-implementing similar controls.
- **Bot identity:** whenever bots are listed or selected (including lists, menus, pickers, chips, and workflow assignments), show each bot’s configured avatar beside its name using the shared `BotAvatar` component. Preserve the avatar in the selected value. Do not substitute provider logos, initials, or generic icons for an available bot’s avatar.
- Prefer proven UI libraries and primitives where possible, especially Radix-based components, instead of building custom controls from scratch.
- Only build custom UI primitives when the existing library options genuinely do not fit the requirement or would create a worse result.
- **Menus and popovers inside modal dialogs:** never use `DropdownMenu` from `renderer/components/ui/dropdown-menu` inside a Radix modal (Settings is one, as is anything rendered within a `Dialog`/`DialogContent`). It portals a plain `<div>` to `<body>`, which the modal makes non-interactive (pointer events off, focus trapped, outside clicks dismiss the dialog), so the menu opens but cannot be clicked. Use `PopoverMenu`/`PopoverMenuItem` from `renderer/components/ui/popover-menu` (or another Radix layer such as `Popover`, `Select` or `ContextMenu`), which stacks above the dialog. Check this whenever you add a menu to a settings section or dialog body.
- Keep props minimal and well named. Prefer passing shaped data rather than many primitive flags.
- Avoid deeply nested conditional rendering. Extract subcomponents when branches become hard to follow.
- Treat side effects carefully. Keep effects small, explicit, and dependency-correct.
- **Custom React hooks** (exported functions whose names start with `use` and that call React hooks) MUST live under **`renderer/components/app/hooks/`** as **`useThing.ts`**. Do not add new `use*.ts` modules directly under `renderer/components/app/`; keep hook entrypoints discoverable in one folder (see **File names and paths**).
- Keep **app-wide logic** (`.ts` helpers, builders, persistence glue) under **`renderer/components/app/logic/`** and **app-level React entry modules** (`.tsx` that used to sit beside them) under **`renderer/components/app/views/`** so the app package root stays organized (see **File names and paths**).
- **Signed-in shell region ports:** new UI in a stable shell region (session center, changes column, modals, workspace sidebar, chrome) should read **`use<Region>Ports()`** from **`renderer/components/app/hooks/`** with types in **`renderer/components/app/types/*Ports.types.ts`**, not deep imports of **`assembleSignedInShellAssembly`** or wide assembly bags. Provider order and memoized port objects live in **`views/signedInShellComposition.tsx`**. Run **`npm run check:shell-assembly-imports`** after adding renderer imports of **`assembleSignedInShellAssembly`** (allowed only under **`renderer/components/app/logic/`** and **`renderer/components/app/views/`**). Signed-in shell **slice assembly** from `AppRoot` wiring belongs in **`logic/buildAppRootSignedInProviderSlicesDeps.ts`** (with wiring types in **`types/appRootSignedInProviderSlicesWiring.types.ts`**), not scattered `buildForge*` / `buildVercel*` calls in **`AppRoot.tsx`**. **`AppRoot`** should memoize **`AppRootSignedInProviderSlicesWiringInput`** and call **`hooks/useAppRootSignedInProviderSlices`**, which delegates to **`logic/assembleSignedInProviderSlicesFromWiringInput.ts`** (hooks before any signed-in-only early return). Flat settings runtime deps are grouped into **`AppShellSettingsRuntimeAssemblyInput`** via **`buildAppShellSettingsRuntimeAssemblyInputFromDeps`** in **`logic/assembleSettingsRuntimeBuildDeps.ts`** (paired with **`assembleSettingsRuntimeBuildDeps`**) and wired through **`logic/buildAppRootSignedInProviderSlicesWiringInput.ts`**.

## Data and State

- Derive state instead of storing duplicate state wherever possible.
- Keep state close to where it is needed, but centralize it when multiple surfaces depend on the same source of truth.
- Do not mix raw transport data, derived UI state, and persistent settings into one unstructured object.
- Prefer pure helpers for mapping, filtering, scoring, parsing, and normalization logic.

## Files and Organization

- Do not create monolithic logic files.
- Do not create catch-all utility modules with unrelated helpers.
- Group code by responsibility and domain, not by vague convenience.
- If a file becomes hard to scan, split it before adding more.
- Keep naming precise. Names should reflect the domain concept, not implementation trivia.

### Name length and folder namespaces

- Keep **file basenames** and **exported identifiers** (classes, React components, and other prominent exported names) at a **reasonable length**. Very long names are hard to scan and usually mean the hierarchy should be expressed in the path instead.
- When the **same words or phrases would repeat** across several related files or types (for example every basename or class name starts with the same multi-word prefix), treat that repeated part as a **folder namespace**: create a `kebab-case` directory for the shared scope and use **shorter basenames and shorter class names inside it**. The path carries the shared context; the basename names the specific unit within that folder.
- Do not encode the full conceptual hierarchy into a single long filename or type name when a parent folder already disambiguates siblings.

### File names and paths (strict)

These rules apply to **first-party** source under `main/`, `renderer/`, `shared/`, and `tests/`. They keep imports predictable on all platforms (`forceConsistentCasingInFileNames`) and avoid mixing `kebab-case` with `camelCase` in the same layer.

1. **Directory names**  
   Use **`kebab-case`**: only lowercase letters, digits, and hyphens between words (for example `workspace-session/`, `panels/settings/`). No underscores, no `PascalCase` or `camelCase` folder names.

2. **TypeScript modules (`.ts`)**  
   Use **`camelCase`** for the basename, starting with a lowercase letter (for example `buildTitleBarProps.ts`, `noraAppClient.ts`, `orchestratorForge.types.ts`, `mainServices.types.ts`).  
   **Dedicated type files** use a **`camelCase` stem** plus the suffix **`.types.ts`** (for example `appUiLayout.types.ts`, not `app-ui-layout.types.ts`).  
   **Custom React hooks** (`use*.ts` that call React hooks) use the same **`camelCase`** basename but MUST live only under **`renderer/components/app/hooks/`** (not loose under `renderer/components/app/`).

3. **`renderer/components/app` layout (logic vs UI)**  
   Under **`renderer/components/app/`**, keep **non-UI TypeScript** and **React UI entry modules** in separate top-level folders so the app root does not mix `.ts` and `.tsx` arbitrarily:
   - **`logic/`** — implementation modules: `.ts` files that are not hooks (`hooks/`), not shared type barrels (`types/` and root `types.ts`), not narrow clients (`clients/`), and not domain constants (`constants/`). Examples: `appUtils.ts`, `buildTitleBarProps.ts`, `agentHandoff.ts`, `browserTabs.ts`. Prefer **`logic/`** (or **`@/components/app/logic/…`**) for non-React helpers even when the closest feature folder is UI-heavy, so feature folders (`chrome/`, `sidebar/`, `panels/`, …) do not accumulate sibling `.ts` next to `.tsx`.
   - **`context/`** — React context and provider-only modules: **`camelCase.tsx`** files that export `createContext` / `Provider` / `useContext` wiring for the app shell (for example `workspaceSidebarContext.tsx`, `appShellBuildContexts.tsx`). Import them via **`@/components/app/context/…`** (or **`../context/…`** from sibling feature folders).
   - **`views/`** — React modules that belong at the app package root: primary **`PascalCase.tsx`** app shells and **`camelCase.tsx`** view-only helpers that are not hooks and not context (for example `signedInWorkspaceViewMount.tsx` when it returns JSX from a named export other than a single root component).
   - **Existing feature folders** (`panels/`, `dialogs/`, `chrome/`, `sidebar/`, `ai/`, `tasks/`, `notes/`, `specs/`, `screens/`, `shared/`) stay as-is; they group UI by surface. Do not add loose `.ts` next to `.tsx` in the same folder—lift shared helpers into **`logic/`** instead.

4. **React component modules (`.tsx`)**  
   If the file’s **primary export** is a React component, the basename MUST be **`PascalCase`** and match that component name (for example `WorkspaceSidebar.tsx` exports `WorkspaceSidebar`).  
   Modules that are **not** “one main component” (for example context wiring under **`context/`**, or a **`camelCase.tsx`** view helper) use **`camelCase.tsx`** the same as `.ts` naming style (for example `workspaceSidebarContext.tsx` under **`context/`**).

5. **Tests**  
   Mirror the source basename with **`.test.ts`** in **`camelCase`** when the implementation is camelCase (for example `sessionService.test.ts` tests `sessionService.ts`). Prefer the same **`@/`**, **`@shared/`**, and **`@main/`** import aliases as application code; `npm run test:unit` runs **`tsc-alias`** after `tsc` so emitted tests and compiled helpers resolve those paths under Node.

6. **Exceptions (do not rename to match the rules)**  
   - **`renderer/components/ui/**`**: keep **kebab-case** filenames aligned with upstream shadcn/Radix-style primitives so updates stay diff-friendly.  
   - **Repository root config** (`package.json`, `tsconfig*.json`, etc.): unchanged.  
   - **Third-party or generated files** under other paths: leave upstream naming unless replacing the vendor file entirely.

## Integration and Provider Design

- Wrap external services behind typed client functions or adaptors.
- Parse and validate provider responses into internal shapes before using them elsewhere.
- Keep provider-specific logic isolated so GitHub, GitLab, Vercel, and future providers can evolve independently.
- Prefer capability-based design when multiple backends may support overlapping but not identical actions.

## Error Handling

- Handle expected failures close to where they occur.
- Convert provider and transport errors into user-meaningful messages before they reach the UI.
- Do not rely on global error handling for expected validation or workflow errors.
- Keep failure states typed and explicit.

## Quality Bar

- Verify every non-trivial change, scaled to its scope. By default, typecheck the affected projects and run only the unit tests covering the code you touched; do not run the full `npm run test:unit` suite after every change. To run specific tests, compile once (`node scripts/cleanUnitTests.mjs && npx tsc -p tsconfig.unit.json && npx tsc-alias -p tsconfig.unit.json && cp package.json dist-tests/`) and then run `node --test dist-tests/tests/unit/<path>.test.js`.
- Run the full unit suite only when asked, before a commit, PR or release, or when a change reaches widely across shared contracts or cross-cutting infrastructure. Some integration-style tests are timing-sensitive under full-suite load; if one fails, rerun it on its own before treating it as a regression.
- Write tests for business logic and behavioral flows when practical, then implement or adjust feature code against those tests.
- Do not require unit tests for React component rendering details; prioritize coverage for domain logic, state transitions, parsing, and user-visible behaviors.
- Do not add or run renderer component, rendering, snapshot, browser, or end-to-end tests unless explicitly requested. For UI changes, default to typechecking and relevant existing unit tests for underlying logic.
- Add regression coverage for bugs where practical, especially when the failure mode is well understood and likely to recur.
- If you touch an area that is already messy, improve it while you are there. Do not layer new complexity onto a weak structure without attempting to simplify it.
- Prefer deleting obsolete code over leaving dead paths, duplicate logic, or outdated branches behind.
- Do not add compatibility hacks, provider quirks, or special cases inline without isolating them and making their purpose clear.
- Maintain a single source of truth for derived state, provider mappings, config, and shared domain logic.
- Never let raw external payloads leak beyond the integration boundary. Normalize them into internal typed models first.
- Keep naming precise and intention-revealing. If a name is vague, overloaded, or misleading, fix it.
- Write comments for intent, constraints, and non-obvious decisions. Do not comment obvious mechanics.
- Be performance-aware by default. Avoid unnecessary re-renders, oversized effects, repeated fetches, and expensive recomputation in render paths.
- Treat accessibility as a baseline requirement. Interactive UI must have proper labels, keyboard support, and predictable focus behavior.
- Preserve styling consistency. Reuse design tokens, shared primitives, and established patterns before introducing new visual variants.
- Judge solutions by readability, correctness, extensibility, and boundary design, not only by whether they appear to work.

## Versioning (SemVer)

Nora uses Semantic Versioning (`MAJOR.MINOR.PATCH`). Determine the next release version from the accumulated changes in `changelogs/unreleased.md` relative to root `package.json` `version` when cutting a release, rather than defaulting to a patch bump:

- **Major (`X.0.0`)** — Breaking changes or generational milestones: breaking config/workspace/data migrations, breaking Nora MCP/CLI/protocol contracts, dropped OS or runtime support, or a major product overhaul (for example `0.2.x → 2.0.0`). **Requires explicit user approval**; never bump major unprompted.
- **Minor (`X.Y.0`)** — Backwards-compatible new user-visible capabilities: any release with one or more `### Features` entries (new workflows, integrations, tools, providers, settings, or major UX surfaces). Resets `PATCH` to `0` (for example `2.0.10 → 2.1.0`).
- **Patch (`X.Y.Z`)** — Bug fixes (`### Fixes`) and backwards-compatible polish, performance tweaks, or small `### Improvements` with no new features and no breaking changes (for example `2.1.0 → 2.1.1`).

If the user explicitly specifies a target version when asking for a release, use that version.

## Changelog Process

- Maintain changelog files under `changelogs/` as a first-class release artifact: `changelogs/unreleased.md` holds all upcoming changes, and shipped versions live in `changelogs/vX.Y.Z.md`.
- Never write upcoming changes into a shipped `changelogs/vX.Y.Z.md` file or pre-create a versioned changelog file before release; all unreleased changes go in `changelogs/unreleased.md`.
- For every agent-made user-visible change, add one concise changelog line describing that specific change to `changelogs/unreleased.md`.
- When iterating on the same user-visible change within a task, update the existing changelog line for that change instead of adding additional superseded tweak-by-tweak lines.
- Group lines in each changelog file by **kind of change**, using markdown `###` headings so readers and automation can scan quickly. Use **Features** (user-visible additions or meaningful new capabilities—triggers at least a minor bump), **Improvements** (polish, UX refinements, performance, or refactors that are not strictly fixes or net-new features), and **Fixes** (bug fixes and broken-behavior corrections). Place each new line under the correct section; add the section heading if the file does not have it yet. Keep a blank line after each heading and between sections.
- Do not batch changelog updates; update `changelogs/unreleased.md` incrementally as changes are made.
- Keep shipped `changelogs/vX.Y.Z.md` files consistent so automation can reliably read released changelogs and publish website updates.
- Don't write changelog info for internal changes such as documentation generation, tests, or repo-only process updates; it should only be updated for user-visible features, fixes, and improvements.

## Changelog Enforcement

- Update `changelogs/unreleased.md` automatically as part of each agent-made user-visible change.
- Add exactly one line per change, with wording that is specific and user-visible, under the correct **Features**, **Improvements**, or **Fixes** section.
- If `changelogs/unreleased.md` does not exist, create it before completing the change, including any `###` section headings required for the lines you add.
- Before final response, run a completion check:
  1. Confirm `changelogs/unreleased.md` exists and contains the update, and that no shipped `changelogs/vX.Y.Z.md` file was modified.
  2. Confirm each agent-made user-visible change in the task has exactly one changelog line in the appropriate group.
  3. Confirm changelog lines are concise and map to user-visible behavior.
  4. Confirm each line sits under the correct change-type section (Features vs Improvements vs Fixes).
  5. If releasing or tagging, confirm `changelogs/unreleased.md` was finalized into `changelogs/vX.Y.Z.md` and a fresh blank `changelogs/unreleased.md` was created.

## Release Process

Only cut a release when explicitly asked. Each release reaches `main` on `Citosoft/nora` as **one squash commit per version**, so the public history reads as one commit per release.

1. **Verify first.** Typecheck, run the full `npm run test:unit` suite and the `check:*` scripts on the development branch. Commit any work the release should include.
2. **Choose the version and finalize the changelog.** Review `changelogs/unreleased.md` against the **Versioning (SemVer)** rules above (unless the user specified the exact version): bump **minor** if `### Features` is non-empty, **patch** if only `### Improvements` / `### Fixes` are present, and confirm explicitly with the user before any **major** bump. Set root `package.json` (and `package-lock.json`) to `X.Y.Z` via `npm version X.Y.Z --no-git-tag-version`, rename `changelogs/unreleased.md` to `changelogs/vX.Y.Z.md` as the release notes, and create a fresh blank `changelogs/unreleased.md` with empty `### Features`, `### Improvements` and `### Fixes` headings.
3. **Build the squash commit** on top of public `main` with the development branch's exact tree: `git commit-tree 'HEAD^{tree}' -p <public>/main` titled `Release Nora X.Y.Z`, with a short summary that points to the changelog. Put it on a `release/vX.Y.Z` branch and confirm that `git diff --quiet HEAD release/vX.Y.Z` passes.
4. **Check for secret-shaped strings before pushing.** GitHub push protection rejects pushes containing strings that look like credentials, including fake keys in test fixtures. Split such literals (for example `"sk_" + "live_…"`) rather than allowlisting them.
5. **Push the release branch and open a PR** titled `Release Nora X.Y.Z` against `main`. CI runs unit tests on Node 22 across Ubuntu, macOS and Windows, which can differ from a newer local Node. If CI fails, fix it on the development branch, rebuild the squash commit and force-push the release branch.
6. **Merge with rebase** (`gh pr merge --rebase --delete-branch`) so the squash commit lands unchanged, then push an annotated `vX.Y.Z` tag on it. The tag triggers `.github/workflows/release.yml`, which builds macOS, Windows and Linux and publishes the GitHub release. `release-macos.yml` is a manual fallback only.
7. **Fast-forward** any other copy of `main` you work from to the release commit.

## Implementation Standard

- Before adding code, check whether a reusable abstraction already exists.
- Before adding a new abstraction, make sure it reduces real duplication or clarifies a boundary.
- Every change should leave the surrounding code cleaner, clearer, or more reusable than it was before.
- When there are multiple valid approaches, choose the one that is easiest to extend and hardest to misuse.

## Recording Project Knowledge

- If you had to spend real time and effort working out how part of this project works, summarise what you learned in the **Project Knowledge** section below before you finish the task, so later agents don't have to work it out again.
- Record only knowledge that was hard to find: non-obvious data flows, where a feature is actually wired up, hidden coupling between modules, surprising build, test or tooling behaviour, and gotchas that caused wasted effort. Do not record anything that is quick to find by reading the code, a file listing or git history.
- Keep each entry short (a few lines at most) and point to the key files or entrypoints instead of restating the code.
- Before adding an entry, check for an existing one on the same topic and update it rather than adding a duplicate. If you find an entry is wrong or out of date, correct or remove it.
- Group entries under a `###` heading per area (for example `### Agent sessions` or `### Build and packaging`).

## Project Knowledge

<!-- Add hard-won, non-obvious knowledge about how the project works here, grouped by area. See "Recording Project Knowledge" above. -->

### Workspace navigation (sidebar rail, tools, title-bar tabs)

- Global Home is the project-selector overlay in `AppMainCenterContent` → `ProjectSelectorScreen` → `NoWorkspaceHome`, separate from each workspace’s `WorkHome`. Home triage joins the live Inbox, all-workspace threads, loaded task boards and the existing agenda in `useHomeFocus`. Main adds selected mail connectors via shared/focus/mail.ts and shares the original `mail-triage.json` usage ledger across sources. Suppress both the waiting thread and its delegating parent for snoozed requests (`logic/workspace-home/focus.ts`).

- Home triage reads GitHub and GitLab through the built-in forge accounts, not the MCP connectors. Main never holds those tokens: the window sends them with each `focus:home` request, and `getForgeTriage` (`main/orchestrator/forge.ts`) withholds the GitLab token from any host other than the configured one, because `parseForgeRepoSummary` accepts every host containing "gitlab". Work waiting on the user comes from one GraphQL query per repository (`forge-remote/{github,gitlab}Attention.ts`).

- Rail tools (Files, Documents, Terminals, …) are `WorkspaceToolId` routes, not `SidebarMode`s. Adding one touches `constants/workspaceTools.ts`, `logic/workspace-navigation/{tools,preferences,toolSidebars}.ts`, `WorkspaceToolSidebar.tsx`, `WorkspaceToolContent.tsx`, the primary action switch in `sidebar/WorkspaceSidebar.tsx`, and `WorkspaceHomeToolGrid.tsx`. Several of these switches are not exhaustive, so `tsc` will not flag a missed case.
- Code outside the navigation provider (file opens, browser and forge launches, diffs) switches tools by setting `uiState.workspaceToolRequest` via `logic/workspace-navigation/toolRequests.ts`; `hooks/useWorkspaceToolNavigation.ts` applies it.
- `chrome/WorkspaceTitleBarTabs.tsx` coordinates every title-bar tab mode. A new tab mode needs entries in its per-mode records plus `TITLE_BAR_TAB_MODES` and `resolveNaturalTabStripMode` in `logic/titleBarTabStrip.ts`.
- Files and diffs render only in Files mode (`panels/workspace-tools/WorkspaceFilesTool.tsx`, `logic/filesCenter.ts`), not in the thread center. `openFileEditor` switches to Files unless called with `reveal: false` (restores, Documents, Tasks). Diff opens go through `hooks/useCenterDiffController.ts`.
- The workspace file tree is shared by the changes column and the Files sidebar through `context/workspaceFilesContext.tsx`, which is mounted in `views/AppSignedInWorkspaceView.tsx`.
- Saved preferences retire old tool ids in `storedToolSchema` (`preferences.ts`); `files` was a retired pre-2.0 id that now maps to Files mode.

### Work experience and managed providers

- The app role determines the layout and default rail pins. Workspace overrides guide conversations. `readPersonalization` strips the retired `experience` key before strict validation so older settings retain their role and thread preferences.

- Role selection runs in `NativeRuntimeProvider` before `AppRoot` mounts. The separate developer wizard and dependency scan live in `useStartupDependencies`. Personal must open without invoking Git in both `execution/workspaceGit.ts` and `orchestrator/workspaceTarget.ts` because macOS may launch its tools installer even for a probe.
- First-run Work setup must use the provider returned by `install-provider` because the initiating React render still has the pre-install list. Refresh the Personal model catalog after login to bypass cached sign-out results (`WorkSetup.tsx`, `logic/workSetup.ts`).
- Provider execution uses `nativeProviderDiscovery.ts`, while the Settings catalog uses `environmentDetection.ts`. Both need the managed fallback. When upgrading the Claude SDK, refresh the matching archive hashes in `main/providers/managed/releases.ts` from the lockfile.

### Message attachments

- Files and referenced chats ride beside the text as `attachments` / `threadReferences` on the submit command, run, steer effect and user timeline item (`shared/conversations/messageAttachments.ts`); `instruction` may be empty when they are present (checked in `decideCommand`, not the schema, because `runSchema.pick` breaks on refined objects).
- Each adapter builds its native input through `main/execution/turnInput.ts`: Claude and image-capable ACP get re-encoded base64 WebP, Codex gets `localImage` paths, and everything else becomes a path line. Attachment files are read only through `createTurnAttachmentReader` (`main/helpers/composerAttachments.ts`), which refuses paths outside `userData/chat-attachments`; phone uploads are saved there too (`attachmentDirectory`).
- Phones send structured attachments only to runtimes listing the `messages.attachments` capability.

### Performance and memory profiling

- `app.getAppMetrics()` working-set sizes double-count shared Electron framework pages (about 877MB reported vs about 600MB real). Compare `vmmap -summary <pid>` "Physical footprint" for the window's own renderer (`webContents.getOSProcessId()`), and force `HeapProfiler.collectGarbage` before reading `performance.memory`, or runs differ by 30MB+ of uncollected garbage.
- Idle cost is mostly fixed: Chromium and loaded module code (main JS heap about 64MB, renderer about 47MB, a 6.9MB single-file renderer bundle). Growth is per terminal (about 5-7MB renderer plus a 10-15MB shell process) and per mounted thread pane, so memory work targets what stays mounted: `SessionTabPane` `retained` with `useRecentlyActiveIds` (threads, terminals) and `releaseDetachedTerminalSession`.
- A measurement harness is easy to build outside the repo: copy `dist/` to a temp dir with a symlinked `node_modules`, launch `electron -r <preload.js> .`, and drive the real UI through `window.nora` (for example `createTerminal`, `focusTerminal`, `destroyTerminal`). Clean up what it creates in the dev profile (`~/.nora-dev`).
- Many-thread measurements need no providers: launch with `HOME=<tmp>` holding a copy of `~/.nora-dev` (the state root follows `os.homedir()`, but Electron userData does not, so back up and restore any renderer `localStorage` keys you change, e.g. `nora-thread-views:v1:local`). Clone a conversation's rows in `state/execution.sqlite` (`conversation_heads`, `conversation_runs`, `conversation_items`) under new ids with the item ids suffixed, then write a matching layout. Measured on 13 visited 600-item threads: renderer +78-113MB and about 21,000 DOM nodes without the retention cap, +34-49MB and about 7,100 with it.

- Typing latency: a file editor keystroke must not reach `fileEditorState`, which lives at the app root and re-renders the whole shell. `useFileEditorDraft` publishes when typing pauses, so anything acting on a tab's `content` right after typing must go through `settleFileDraft` (`logic/pendingFileDrafts.ts`). Monaco's worker loads from a blob URL; attach to it over CDP to see per-key language requests (inlay hints were a full TypeScript pass per key).
- To measure in isolation, run a built copy with `NORA_DEV_PROFILE=<name>`, which separates both the state root and Electron userData, plus `--remote-debugging-port` and `Emulation.setCPUThrottlingRate`.

### Turn cost and usage

- Runtimes report spend as a running total, not per turn: Claude's `total_cost_usd` is cumulative for one `query()` (a live session spans many turns, and a resumed session's first result already includes earlier turns), and ACP `usage_update.cost` is cumulative per session. `main/providers/turnSpend.ts` splits these into per-turn shares, which become `run.cost`. A resumed or loaded session's first turn stays unknown on purpose. Claude crash results can carry a zeroed total, so zeros are never observed.
- `run.usage` holds tokens only (ACP never reports tokens), and `run.servedModel` is the model Claude reports actually answering, which can differ from the requested alias in `conversation.provider.model`.
- Connector tool calls carry a `ConnectorCaller` (conversation, app, routine, task import or unattributed), which policy approvals and usage records use to say what acted.
- Org usage records (`main/org-server/usage/`) are built from the engine event stream, only for runs this session saw running (old runs re-emit `run` events when their review settles), only while an org is active, and queue in `org-usage-outbox.json` before batched `ingest-usage` uploads. Usage batch and per-record limits in `ORG_LIMITS` are sized together so a worst-case batch fits `requestBodyMaxBytes`; change them together.
- The "Sent / Never sent" list members see (`USAGE_SHARED_FIELDS` in `shared/org-server/usageInsights.ts`) describes `buildUsageRecord`; change both together. Whether admins see members by name is `usageMemberView` on the org policy (default anonymous), enforced by the org server's summary, not the UI.

### Org servers (multiplayer)

- `apps/org-worker` is the org server for Nora Cloud and self-hosting (same build, config only). Contracts live in `shared/org-server/`; sign-in is a Nora server token from `remote-api` `POST /v1/server-tokens`, bound to one server origin (`aud`) and verified against `remote-api`'s `/.well-known/jwks.json`. Clerk Organizations is deliberately not used.
- Core logic in `apps/org-worker/src/core/` is synchronous over a `SqlDatabase` port so each org operation runs in one transaction without yielding; anything async (hashing invite codes and definitions) happens in the HTTP handler before calling the org. Operations are data (`OrgOperation`) sent to one `call` entry point; platform APIs stay in `src/cloudflare/`.
- Worker tests run the real core on Node's built-in `node:sqlite` (`test/fakes/sqliteDatabase.ts`). For a runtime check, `wrangler dev` runs workerd; signed-in calls need `--var JWKS_URL:` pointing at a local server publishing a test key, with tokens signed for `aud: http://localhost:8787`.
- The org web admin is `apps/org-web`, built to `dist/admin` and served by the org worker (`src/http/webAdmin.ts`). Its sign-in needs three settings to agree: the page's origin in `remote-api`'s `SERVER_SIGN_IN_ORIGINS` (never also in `ALLOWED_ORIGINS`), `CLERK_PUBLISHABLE_KEY` on the org worker, and the content security policy in `webAdmin.ts`. A new `remote-api` version takes a minute or so to reach every request.
- The org client and server token cache are shared by the desktop and the web admin (`shared/org-server/{client,serverTokenCache}.ts`). In a browser pass `fetch` wrapped in a function, or it throws "Illegal invocation".
- No Cloudflare binding can list every org, since each is its own Durable Object. Nora Cloud therefore keeps a D1 directory (`src/core/directory.ts`, binding `DIRECTORY`), read by a separate private staff site, so changing its tables means updating that site first. Orgs are listed when created or used; `directory/catchUp.mjs` adds older ones by listing stored objects through Cloudflare's API. Self-hosted servers have no binding and report nothing.
- Billing exists only where the org worker has the `BILLING` service binding (Citosoft's private billing Worker, which alone holds the Stripe key and trusts its caller). `core/billing.ts` checks for an owner, reports the number of people and hears back when the org becomes read-only; a failed report is retried on the next use. An org locks only on an answer received after its deadline (`core/standing.ts`), and every new `OrgOperation` must say there whether read-only stops it. It reuses `org.manage` because released desktops reject an org detail that lists an unknown permission, so never add to `ORG_PERMISSIONS` without planning for that. The public price page is separate.
- Activity payloads use `kind` as the discriminator, so library references use `itemKind` for the item's kind.
- Invite links are served by the org server itself (`<server>/join/<orgId>/<code>`, Nora Cloud is `https://teams.withnora.run`), so the link's origin identifies the server; the page opens `nora://join/<orgId>/<code>[?server=]`. Both forms are built and parsed only in `shared/org-server/inviteLinks.ts`.
- The session's active org (policies, approvals, usage) is owned by main: the organisation service resolves it (saved choice while the user still belongs to it, else the first org), persists it in `org-servers.json` and publishes it as `OrganizationView.activeOrg`. `main/org-server/activeOrg.ts` reads it for policies, approvals and usage, and the renderer's `selectOrg` sends a `select-org` request instead of keeping its own copy.
- Desktop side lives in `main/org-server/` (composed in `desktop.ts`, wired in `main.ts`): server tokens come from `RemoteControlPlane.issueServerToken` and are cached per session and origin; every signed-in call is an `OrgAction` from `shared/org-server/actions.ts`, which owns the route table and result schemas (the org-worker test `actionRoutes.test.ts` checks each action reaches its server route). The renderer uses `window.nora.organizations` (`run` returns a typed `OrgRunOutcome`, since custom error fields do not survive the context bridge). Events use `ws` because the socket needs an Authorization header. Only `nora://join` links are taken from the OS; web invite links are pasted in the app.

### Workflow triggers and scheduling

- Routines and workflows share the scheduling core in `main/scheduling/` (due timer, missed-run settlement, connector polling). Routine-only rules (quiet hours, daily caps, chaining, auto-pause) stay in `main/bots/routines/`. The trigger contract is `shared/loops/triggers.ts`; `LoopDefinition.trigger` and `triggerEnabled` default to manual/off for stored definitions (`loopStore` migrates on read).
- `main/loops/loopTriggers.ts` is the runtime: its state (next run, poll baseline, last outcome) lives in `workflow-triggers.json`, not on the definition. It re-reads the definition at fire time, and `workflow-finished` only reacts to runs it saw in progress this session (fed by `notifyRunChanged` in `main.ts`). Chains stop after four links.
- Automatic and tool-started runs share `main/loops/launchRun.ts`, which uses `orchestrator/projectWorkspace.ts` to resolve live state or an inactive summary. Background preparation must persist just the target worktree, since `persistWorkspaceState` saves the active session and its UI selections.

### Agent browser

- The page `browser_open` shows is a `<webview>` in `AgentBrowserPeekCard`, and the webview's layout size is the agent's viewport. Scale it with a CSS transform (`AgentBrowserViewport.tsx`), never by resizing it: screenshots and CDP click coordinates stay at the full layout size under a transform. `opacity: 0` or an off-screen position stops Chromium drawing it, so `Page.captureScreenshot` never returns; hiding the card at its normal size with `opacity: 0.01` keeps working.

### Codex runtime

- Codex sends `mcpServer/elicitation/request` for its confirmation before any non-read-only MCP tool marked open-world or destructive, and for an MCP server's own forms and sign-in links. `providers/codex/elicitation.ts` maps it through the shared `mapMcpElicitation`; each pending request carries its own `reply` converter (`CodexPendingRequest`). An unhandled method is refused without any UI, which Codex reports as "user rejected MCP tool call". Regenerate Codex's protocol with `codex app-server generate-json-schema --out <dir>` to see which server requests exist.
- The fixture server for adapter tests is `tests/unit/main/execution/fixtures/codexServer.cjs`; add a `NORA_CODEX_FIXTURE_MODE` there to exercise a new native request.

### Agent settings

- Both `get_settings` and `update_settings` return the same projection in `main/nora-tools/operations/settings.ts`. Keep the nested allowlists in `shared/nora-tools/settings.ts` explicit. The separate agent window bridge (`shared/nora-tools/windowSettings.ts`) must never request integration tokens from renderer storage.

### Chat activity

- In a DM, `ThreadViewContent.tsx` supplies both `workThreads` (this chat’s descendants) and `botWorkThreads` (the bot’s cross-chat Work list, deliberately excluding the answering tasks). Activity needs the former. Tool history and the original `chatText` are on the child timelines, while the coordinator stores replies and transient waits.

### Nora's chat model

- The direct chat itself stays on `DIRECT_BINDING`. Its child task runs the model. For follow-ups, `main/bots/direct/worker.ts` compares the explicit `personalization.noraChatModel` with that task and passes `providerChange` through `startBotAsk` on the next submit, where the execution host saves context. New-thread defaults alone do not switch open tasks.

### Nora's first-load welcome

- The `welcome-nora` personalization request (`main/personalization/service.ts`) is the single gate: it checks `personalization.noraWelcomedAt`, a runtime and the Personal workspace, saves the time, then `sendChatIntro` (`main/bots/direct/intro.ts`) opens Nora's global direct chat and submits `buildNoraWelcomeInstruction` behind the hidden `BOT_INTRO_MARKER`. The renderer only nudges it through `hooks/useNoraWelcome.ts`.
- A gallery entry's `registration` must match its sign-in server: check the server's OAuth metadata (the `WWW-Authenticate` `resource_metadata` of an unauthenticated MCP `initialize`, then the authorization server's `registration_endpoint`). `dynamic` on a server without one adds a connector that can never sign in ("does not support dynamic client registration"). Some vendors answer 403 to non-browser clients, so verify those by adding them in the app.
- Chat connector cards have two paths. A trailing “Connect <service>” in a reply becomes a gallery setup card via `shared/connectors/chatOffers.ts`. A live `sign_in_connector` call instead waits on `requestConnectorSignIn` in `main/connectors/authPrompts.ts` with both task and parent chat ids. Only the Authorize button invokes OAuth via `registerConnectorAuthPromptIpc`.
- Nora manages connectors through `list_connectors` / `add_connector` / `sign_in_connector` / `update_connector` / `remove_connector` (`main/nora-tools/operations/connectors.ts`, wrapping `ConnectorService`). Only OAuth servers are added there: API-key servers and gallery entries with `registration: "client"` need secrets that must not pass through chat, so they stay in Settings → MCP Servers. Nora can own routines: `botId: "nora"` resolves through `chatBotFor`, the scheduler's `startThread` dep (wired in `nativeRuntime.ts` through `directWorker`) starts her routine threads as ordinary Nora threads, and `routine*`/`create_routine` default to her when `bot_id` is omitted. A routine owner in the renderer is a `RoutineOwner`, not a `BotDefinition`. Her tool guidance is `NORA_PROACTIVE_GUIDANCE` in `main/nora-tools/runContext.ts`.

### Built-in email connections

- The `nora-mail://` identifiers in `shared/connectors/mail.ts` stay local. Both Home and apps (`main/connectors/toolClient.ts`) and threads (`gateway.ts`) dispatch to `mail/server.ts` after policy checks. Keep their tool definitions aligned with `shared/focus/mail.ts`. Only conversation calls receive the chat draft approval callback. Home and other background callers must never receive it.
- The bundled Softeria CLI has its own credential cache. Keep the per-call profile isolated, keytar off, and the cache filenames in `main/connectors/mail/microsoft.ts` in sync when updating the package.

### Connector OAuth clients

- Services whose servers do not register clients (`registration: "client"` in the gallery) need an OAuth app. For Google, Nora supplies its own "Nora Desktop" client from the build: `NORA_GOOGLE_CLIENT_ID` / `NORA_GOOGLE_CLIENT_SECRET` go through `scripts/generate-oauth-build-config.mjs` into `dist/runtime/oauth-build-config.json`, read in main by `main/connectors/bundledClients.ts` (used by `ConnectorOAuthClient`). The window only learns which families are covered, via the `__NORA_BUNDLED_OAUTH_FAMILIES__` define, and decides with `needsOwnClient(entry, families)`. Release CI passes both from GitHub secrets; with them unset, behaviour is the old "paste your own client".
- Google no longer shows an existing client's secret in the console; a new one must be added to see it (once).

### Renderer assets

- The app protocol only serves flat filenames in `brand-icons/` and `product-icons/` (see `main/account/assets.ts`). The build copies nested folders too, so check generated URLs with `accountAssetPath` for both account schemes.

### Development builds

- `scripts/dev.mjs` forks `scripts/watchMain.mjs` to stage TypeScript output before alias resolution and atomic publication. Concurrent `tsc --watch` and `tsc-alias -w` writes to live `dist` previously left unresolved imports or truncated modules when multiple dev sessions shared a checkout.

### Mobile and web app (`apps/mobile`)

- Demo mode (sign-in screen → "explore the demo") exercises every screen offline from `src/demo/`; it returns no older history, so paging needs a patched `timeline`. A page reload leaves demo mode. The strip's connection picker breaks the demo computer: `src/demo/transport.ts` fakes only requests and the socket, so the real session, reconnect and error code runs. What screens show while disconnected is decided in `src/state/connectionHealth.ts`. `CI=1 expo start` disables file watching and silently serves old code.
- `hooks/useChatScroll.ts`: web and native keep the reading position differently when older messages load. Virtualisation is off on web because estimated row heights make the correction drift, and `FlatList.scrollToEnd` stops short of the content's padding and gaps.
- Bot faces on phones use the desktop's geometry (`shared/bots/avatar/`) through `react-native-svg`. The remote API's response schemas are strict, so an already-shipped phone rejects any new field: add fields only behind a request the new client makes (as `GET /v1/bots?include=lastMessage` does) or a new capability and route.
- Nora is not in the bot settings: `main/remote-access/http/botChats.ts` puts `NORA_CHAT` at the head of the phone's bot list. On phones draw any chat partner with `SpeakerAvatar` (Nora wears the app's mark), and keep `BotAvatar` for the bot editor.
- A bot profile's routines and notification switch use `shared/remote-access/botProfile.ts`. Muted bots live in `phone-muted-bots.json` in the state directory, not in app settings; `main/inbox/phoneMutedBots.ts` finds an item's bot through its parent chats, because a bot's work threads need not carry the bot themselves.
- Diffs already reach phones inside `changes` and `review` timeline items; no separate endpoint is needed. The desktop's "Settle" is "Archive" on phones (`conversations.update`), and it refuses while work is running.
