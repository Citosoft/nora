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
- Run the full unit suite only when asked, before a PR or release, or when a change reaches widely across shared contracts or cross-cutting infrastructure. Some integration-style tests are timing-sensitive under full-suite load; if one fails, rerun it on its own before treating it as a regression.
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

## Commits

- Commit work as it is completed, without waiting to be asked. Once a change is finished and verified to the **Quality Bar**, commit it before starting the next piece of work or giving the final response.
- Make each commit one coherent, self-contained change, together with its tests, docs and changelog line. Split a larger task into a commit per completed part, and do not commit broken or half-finished work.
- Commit only your own changes. The working tree often holds other people's or agents' uncommitted work, so check `git status` and the staged diff first, stage specific paths (or only your hunks in a shared file), and never use `git add -A` or `git commit -a`. Leave anything already staged by someone else out of your commit, and still staged.
- Write a short, imperative subject that describes the outcome (for example `Fix a timing flake in the provider catalog cache test`), and add a body only when the reason is not obvious.
- Commit to the current development branch, never directly to `main`. This does not cover pushing, opening PRs, tagging, or rewriting existing commits: do those only when asked.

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
5. **Push the release branch and open a PR** titled `Release Nora X.Y.Z` against `main`. CI runs unit tests on Node 22 across Ubuntu, macOS and Windows, which can differ from a newer local Node. This is the only test run a release gets, because the tag build does not repeat it, so wait for all three platforms to pass before merging. If CI fails, fix it on the development branch, rebuild the squash commit and force-push the release branch.
6. **Merge with rebase** (`gh pr merge --rebase --delete-branch`) so the squash commit lands unchanged, check that `main` has the exact tree CI passed (`git diff --quiet <tested commit> <public>/main`), then push an annotated `vX.Y.Z` tag on it. The tag triggers `.github/workflows/release.yml`, which builds macOS, Windows and Linux and publishes the GitHub release. `release-macos.yml` is a manual fallback only.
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
- Keep `useNavigationHistory` and the Back button mounted above the strip visibility check in `WorkspaceTitleBarTabs`. Home and tools without tabs hide the strip. A file can appear in both Files and Documents with the same tab ID, so history needs the mode as well as the ID.
- Files and diffs render only in Files mode (`panels/workspace-tools/WorkspaceFilesTool.tsx`, `logic/filesCenter.ts`), not in the thread center. `openFileEditor` switches to Files unless called with `reveal: false` (restores, Documents, Tasks). Diff opens go through `hooks/useCenterDiffController.ts`.
- The workspace file tree is shared by the changes column and the Files sidebar through `context/workspaceFilesContext.tsx`, which is mounted in `views/AppSignedInWorkspaceView.tsx`.
- Saved preferences retire old tool ids in `storedToolSchema` (`preferences.ts`); `files` was a retired pre-2.0 id that now maps to Files mode.

- Direct SSH workspaces are never in the native host's catalog, so they have no threads: only terminals and `createAgent` run over SSH. `resolveLocalProject` (`main/personalization/localProject.ts`) refuses them with the reason, and the renderer checks `logic/remoteWorkspace.ts` before offering threads. `ThreadWorkspaceCenter` shows `RemoteWorkspaceHome` for them because no native workspace is focused.

### Work experience and managed providers

- The app role determines the layout and default rail pins. Workspace overrides guide conversations. `readPersonalization` strips the retired `experience` key before strict validation so older settings retain their role and thread preferences.

- Role selection runs in `NativeRuntimeProvider` before `AppRoot` mounts. The separate developer wizard and dependency scan live in `useStartupDependencies`. Personal must open without invoking Git in both `execution/workspaceGit.ts` and `orchestrator/workspaceTarget.ts` because macOS may launch its tools installer even for a probe.
- First-run Work setup must use the provider returned by `install-provider` because the initiating React render still has the pre-install list. Refresh the Personal model catalog after login to bypass cached sign-out results (`WorkSetup.tsx`, `logic/workSetup.ts`).
- Provider execution uses `nativeProviderDiscovery.ts`, while the Settings catalog uses `environmentDetection.ts`. Both need the managed fallback. When upgrading the Claude SDK, refresh the matching archive hashes in `main/providers/managed/releases.ts` from the lockfile.

### Message attachments

- Desktop paste pills are a local projection of plain draft text in `ComposerEditor.tsx`. For whitespace fidelity check `nativeDraftIntent.ts`, both submit and run schemas in `shared/conversations/contracts.ts`, and `main/execution/turnInput.ts`. Direct and group bots also rebuild the prompt from timeline items via `chatTurnTranscript` in `main/bots/chats/transcript.ts`, where the current request must stay outside the history budget.

- Devices and models tagged with "@" are saved in the text as `[@name](nora://device/…)` or `[@name](nora://model/…)` links carrying exact IDs (`shared/conversations/composerTags.ts`), and `DEVICE_GUIDANCE` in `runContext.ts` explains them to agents. Anywhere that shows message text without pills must use `messageLabel`, and a thread's first title must come from `promptTitle`, or automatic naming no longer recognises it.
- Files and referenced chats ride beside the text as `attachments` / `threadReferences` on the submit command, run, steer effect and user timeline item (`shared/conversations/messageAttachments.ts`); `instruction` may be empty when they are present (checked in `decideCommand`, not the schema, because `runSchema.pick` breaks on refined objects).
- Each adapter builds its native input through `main/execution/turnInput.ts`: Claude and image-capable ACP get re-encoded base64 WebP, Codex gets `localImage` paths, and everything else becomes a path line. Attachment files are read only through `createTurnAttachmentReader` (`main/helpers/composerAttachments.ts`), which refuses paths outside `userData/chat-attachments`; phone uploads are saved there too (`attachmentDirectory`).
- Phones send structured attachments only to runtimes listing the `messages.attachments` capability.

### Live thread updates

- Thread views and the sidebar only refresh from watch hints sent by main (`main/execution/viewSubscriptions.ts`), so a watch that ends without the page knowing freezes every status until a view remounts. An endpoint closing one sends a `closed` hint, and clients from `clients/liveConversationClient.ts` then watch again; use that one in the window, not the bare `createConversationClient`. Electron fires `did-start-navigation` before `will-navigate` can block a link, so never treat a started navigation as the page leaving; `did-navigate` means it left.

### HTML in messages

- Only agents' replies pass `renderHtml` to `MarkdownRenderer`. Fenced `html` blocks load through `registerHtmlPreviewIpc` on the single-use `app-<token>` origins MCP widgets use, never `srcdoc`, which would inherit the window's looser policy. A policy cannot stop a frame navigating itself, so `hostedFrameNavigation.ts` blocks that for both. `messageHtml.ts` keeps unknown or unclosed tags as text, because parsing them silently drops words like `<Provider>`.

### Performance and memory profiling

- `app.getAppMetrics()` working-set sizes double-count shared Electron framework pages (about 877MB reported vs about 600MB real). Compare `vmmap -summary <pid>` "Physical footprint" for the window's own renderer (`webContents.getOSProcessId()`), and force `HeapProfiler.collectGarbage` before reading `performance.memory`, or runs differ by 30MB+ of uncollected garbage.
- Idle cost is mostly fixed: Chromium and loaded module code (main JS heap about 64MB, renderer about 47MB, a 6.9MB single-file renderer bundle). Growth is per terminal (about 5-7MB renderer plus a 10-15MB shell process) and per mounted thread pane, so memory work targets what stays mounted: `SessionTabPane` `retained` with `useRecentlyActiveIds` (threads, terminals) and `releaseDetachedTerminalSession`.
- Use synthetic conversations and a disposable profile for memory measurements. Changing `HOME` moves the state root but leaves Electron's user data and renderer storage in place. Isolate both before testing.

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
- Worker tests run the real core on Node’s built-in `node:sqlite` (`test/fakes/sqliteDatabase.ts`). For a runtime check, `wrangler dev` runs workerd; signed-in calls need `--var JWKS_URL:` pointing at a local server publishing a test key, with tokens signed for the local origin.
- The org web admin is `apps/org-web`, built to `dist/admin` and served by the org worker (`src/http/webAdmin.ts`). Its sign-in needs three settings to agree: the page's origin in `remote-api`'s `SERVER_SIGN_IN_ORIGINS` (never also in `ALLOWED_ORIGINS`), `CLERK_PUBLISHABLE_KEY` on the org worker, and the content security policy in `webAdmin.ts`. A new `remote-api` version takes a minute or so to reach every request.
- The org client and server token cache are shared by the desktop and the web admin (`shared/org-server/{client,serverTokenCache}.ts`). In a browser pass `fetch` wrapped in a function, or it throws "Illegal invocation".
- No Cloudflare binding can list every org, since each is its own Durable Object. Nora Cloud therefore keeps a D1 directory (`src/core/directory.ts`, binding `DIRECTORY`), read by a separate private staff site, so changing its tables means updating that site first. Orgs are listed when created or used; `directory/catchUp.mjs` adds older ones by listing stored objects through Cloudflare's API. Self-hosted servers have no binding and report nothing.
- Billing exists only where the org worker has the `BILLING` service binding (Citosoft's private billing Worker, which alone holds the Stripe key and trusts its caller). `core/billing.ts` checks for an owner, reports the number of people and hears back when the org becomes read-only; a failed report is retried on the next use. An org locks only on an answer received after its deadline (`core/standing.ts`), and every new `OrgOperation` must say there whether read-only stops it. It reuses `org.manage` because released desktops reject an org detail that lists an unknown permission, so never add to `ORG_PERMISSIONS` without planning for that. The public price page is separate.
- Nora Plus belongs to a person, not an org, but is sold on the org web admin's `/admin/plus` page (`/v1/plus`, binding `PLUS` to the billing Worker's `PlusService`), because only that page may sign in to an org server. `apps/remote-worker` has the same binding and asks who has it. The same page shows the free trial, which it gets from the account service over the org worker's `ACCOUNT_PLANS` binding. Bindings name entrypoints, so deploy the billing Worker, then `apps/remote-worker`, then `apps/org-worker`. Accounts are deleted only in Clerk (its dashboard or profile window), so Plus is cancelled by Clerk's `user.deleted` webhook (`/v1/webhooks/clerk` on `apps/remote-worker`, `src/clerk/accountEvents.ts`), which needs an endpoint in each Clerk instance and its `CLERK_WEBHOOK_SIGNING_SECRET`.
- Activity payloads use `kind` as the discriminator, so library references use `itemKind` for the item's kind.
- The invite origin identifies the org server. Build and parse both web and desktop links through `shared/org-server/inviteLinks.ts`. Use synthetic codes in examples and fixtures.
- The session's active org (policies, approvals, usage) is owned by main: the organisation service resolves it (saved choice while the user still belongs to it, else the first org), persists it in `org-servers.json` and publishes it as `OrganizationView.activeOrg`. `main/org-server/activeOrg.ts` reads it for policies, approvals and usage, and the renderer's `selectOrg` sends a `select-org` request instead of keeping its own copy.
- Desktop side lives in `main/org-server/` (composed in `desktop.ts`, wired in `main.ts`): server tokens come from `RemoteControlPlane.issueServerToken` and are cached per session and origin; every signed-in call is an `OrgAction` from `shared/org-server/actions.ts`, which owns the route table and result schemas (the org-worker test `actionRoutes.test.ts` checks each action reaches its server route). The renderer uses `window.nora.organizations` (`run` returns a typed `OrgRunOutcome`, since custom error fields do not survive the context bridge). Events use `ws` because the socket needs an Authorization header. Only `nora://join` links are taken from the OS; web invite links are pasted in the app.

### Workflow triggers and scheduling

- Routines and workflows share the scheduling core in `main/scheduling/` (due timer, missed-run settlement, connector polling). Routine-only rules (quiet hours, daily caps, chaining, auto-pause) stay in `main/bots/routines/`. The trigger contract is `shared/loops/triggers.ts`; `LoopDefinition.trigger` and `triggerEnabled` default to manual/off for stored definitions (`loopStore` migrates on read).
- `main/loops/loopTriggers.ts` is the runtime: its state (next run, poll baseline, last outcome) lives in `workflow-triggers.json`, not on the definition. It re-reads the definition at fire time, and `workflow-finished` only reacts to runs it saw in progress this session (fed by `notifyRunChanged` in `main.ts`). Chains stop after four links.
- Automatic and tool-started runs share `main/loops/launchRun.ts`, which uses `orchestrator/projectWorkspace.ts` to resolve live state or an inactive summary. Background preparation must persist just the target worktree, since `persistWorkspaceState` saves the active session and its UI selections.

### Worktrees and checkout paths

- Every new worktree goes through `createWorktree` in `main/orchestrator/worktrees.ts`, which starts from main or master unless given a `baseRef`. Delegated workers (`main/helpers/workerWorkspaces.ts`) pass `HEAD` on purpose, so they see the branch their task is about.
- Compare local folders with `localWorkspaceRootsEqual`: on Windows, Git spells out short names (`RUNNER~1`), and only `realpathSync.native` expands them. Windows also refuses to rename over a file that is open, so replace files through `main/helpers/replaceFile.ts`. Public CI is the only place either shows up.

### Agent browser

- The page `browser_open` shows is a `<webview>` in `AgentBrowserPeekCard`, and the webview's layout size is the agent's viewport. Scale it with a CSS transform (`AgentBrowserViewport.tsx`), never by resizing it: screenshots and CDP click coordinates stay at the full layout size under a transform. `opacity: 0` or an off-screen position stops Chromium drawing it, so `Page.captureScreenshot` never returns; hiding the card at its normal size with `opacity: 0.01` keeps working.

### Runtime without Electron

- `openNativeRuntime` (`main/helpers/nativeRuntime.ts`) must load under plain Node so a server can host it. Anything Electron-backed is passed in as an option from `main.ts` (`secretCodecs`, `computerUseDriver`, `windowSettings`, `settingsSync`), and `npm run check:runtime-imports` fails if the runtime reaches an `electron` import. Large local files go under `getUserDataDirectory()`. `tests/unit/main/runtime/headlessRuntime.test.ts` runs a thread this way.
- Every install calls its own environment `"local"`, which is stored in the execution database, conversation workspaces and thread layout keys, and hashed into checkout IDs (`main/execution/checkoutIdentity.ts`). Never rewrite it. A client of another machine should translate it at its boundary, using the remote-access `installationId` as the machine's stable ID.
- Other desktops control threads through `POST /v1/threads/execute` and `/v1/threads/read` (capability `threads.control`), which take the window's own gateway requests; reads share `main/execution/readConversation.ts`. The host maps a checkout to its registered folder and ignores the caller's path, but trusts `additionalDirectories` and `source`, so `main/remote-access/http/threads.ts` refuses those. A new command kind needs an audit action there, and a new command field naming a path or changing an agent's tools needs a check there.
- Views reach threads only through a `ConversationEndpoint` (`main/types/execution/endpoint.types.ts`): `execution/localEndpoint.ts` for this computer, `main/remote-runtimes/endpoint.ts` for others, whose `environmentId` is the other computer's `installationId`. `remote-runtimes/environment.ts` translates `"local"` field by field, so a new contract field holding an environment must be added there; do not search and replace, because widget data holds arbitrary JSON.
- A remote endpoint answers `events` reads from the streamed events where it can (`eventBuffer.ts`). It must go to the host for runs (the socket trims them for phones), across a cursor gap, and whenever a view has seen a newer cursor than the stream has delivered, or views silently skip updates. Main connects at startup and on sign-in (`start()`), and checks the account again every 15 minutes. `tests/unit/main/remote-runtimes/remoteFixture.ts` runs several computers on loopback.
- In the window, `logic/remote-runtimes/store.ts` holds the other computers and which one is on screen. The same project has the same workspace ID on two computers, so always look workspaces up under a `runtimeId`. The workspace frame (sidebar, tabs, center) is shared by every computer: `useWorkspaceComputer()` gives the one on screen and what it supports, and `computerFeatures` (`logic/remote-runtimes/features.ts`) is the one place to turn on a tool, the changes column or the terminal dock for other computers. It follows what each computer `offers`, and the Work layout gets no remote tools. This computer's center stays mounted but hidden meanwhile. Remote threads render inside `RemoteThreadScope`, which withholds this computer's shell regions (files, diffs, Git, organisations); code in a thread view that touches this computer's files, accounts or prompts must check `useRemoteHost()`. Threads and tools show the chosen computer (`belongsToComputer`); the Bots list shows every computer. Inbox, Apps, Mobile and Home belong to no workspace, so they only cover it: `selectedId` stays set while `activeId` (on screen) is null, and Threads, Bots or a tool uncovers it. Opening a tool, workspace or ordinary thread on this computer leaves it (`useReturnToThisComputer`, `localMoves.ts`).
- Files, Git and terminals on another computer go through `/v1/workbench` (contract `shared/remote-access/workbench.ts`, host `main/remote-access/workbench/`, capabilities `workspace.files` and `workspace.terminals`; only servers offer terminals). Saves carry the version that was read and are refused if the file changed since. Paths are checked through symlinks (`requireInside`), so keep that on any new operation. In the window, `logic/remote-workbench/store.ts` holds one workbench per computer and the open tool lives there, not in `useWorkspaceNavigation`, whose tools are this computer's. Files and changes follow the checkout of the thread on screen (`followThreads.ts`).
- Bots on another computer: the list comes with its boot, chats use the ordinary threads routes, and changes go through `POST /v1/bots/definitions` (capability `bots.definitions`; phones keep the smaller `/v1/bot-settings`). `RemoteThreadScope.request` sends only bot changes there and refuses other settings. Computers do not announce bot changes, so `useRemoteBotsFollow` re-reads them for every online computer in the list. The list (`logic/bot-list/`, `panels/bots/list/`) spans computers and is shared by the Bots sidebar and the Bots home through `useBotList`. Both must stay outside any `RemoteThreadScope` (for another computer, `RemoteThreadCenter` mounts the Bots home beside the scope); only the dialogs mount inside the scope of the computer they act on. Key its rows by computer, workspace and bot. There is one Nora, this computer's: other computers still run their own (for their phones and own windows), but the list and the Bots badge leave them out. Home files, skills, notes, connectors and chat branches still read this computer's data, so views hide them when `useRemoteHost()` is set.
- Routines on another computer go through `POST /v1/bots/routines` (capability `routines.manage`; phones keep `/v1/bots/:id/routines`), and run there on that computer's scheduler. Views take a `RoutineSource` (`useRoutineSource`, `useRoutineComputers`); a remote one is read again after changes made here and every 20 seconds while shown, because computers do not announce routine changes. The calendar spans computers like the Bots home, so it too stays outside any `RemoteThreadScope`. A scheduler failure meant for the user must be a `RoutineRequestError` or `RoutineScheduleError`, or other computers only see a general message.
- Agents reach other computers through `main/nora-tools/devices/` (`list_devices`, and `device` on the workspace, model and thread tools), using the same remote endpoints as the window. A thread started there is an ordinary one: that computer refuses the `worker` source and a parent it does not have. The link to the thread that started it lives only here, in `device-threads.json`, which `message_thread` and `wait_for_threads` check. It uses that computer's default permissions, never the caller's. A server has no account, so its own agents see no other devices.
- Every install has a Personal workspace, but the window offers only this computer's. `logic/remote-runtimes/ownWorkspaces.ts` holds the rule: another computer's is never listed or counted, `store.ts` renames it after the computer, and bots and drafts start there only while that computer has no other workspace. List or choose another computer's workspaces through those helpers, not `boot.workspaces`. Agents' device tools and phones still see it.
- To check real bot replies without a second machine, run `openServerHost` with a temporary directory and replace `createServerRemoteAccess` with one that hands its options to `startRuntimeServer`; `runtimeFixture` has no bot coordinators and refuses bot chats.
- Plan limits: `GET /v1/plan` on `apps/remote-worker` (`src/plan/service.ts`) says how many devices the account may have and how long its bots may work on servers. The trial is one date per account in Clerk private metadata, started by the desktop when a server first reports a bot. The desktop (`shared/remote-access/client/serverBots.ts`) passes the end date to each server (`POST /v1/bots/allowance`, capability `bots.allowance`), which keeps it and by itself refuses bot work and skips routines after it. The refusal sits in the execution host (`botsPaused`, `main/execution/botWork.ts`), because work also reaches bots through Nora, other agents and threads created with a first message. New bots are refused in `applyBotRequest` (`main/bots/botRequests.ts`), which every way of creating one goes through; editing and deleting stay possible. Phones do the same for servers they connect to (`apps/mobile/src/plan/botLimits.ts`), through the shared `createServerBots`. Nothing is limited unless `SERVER_BOTS_TRIAL_DAYS` is set on the Worker, and failing to reach billing never limits anyone.
- Remote terminals stream over `/v1/terminals/stream`; `main/remote-runtimes/terminals.ts` reconnects and resumes by output offset. In the window their session IDs are `remote-terminal:<runtimeId>:<terminalId>`, which `noraTerminalClient` routes, so the ordinary terminal view works and local session pruning must skip them.
- Each connection also follows that computer's inbox (`remote-runtimes/inbox.ts`): read after anything there changes, and once a minute because marks, workflows and connectors changing on the host emit no conversation event. The last one is kept while it is offline. Organisation items are dropped there, since this computer lists them itself. In the window every other computer has its own ordinary inbox store (`RemoteHost.inbox`), which is also the unread source for its threads; `useInboxItems()` merges them with this computer's. Inbox item IDs and thread IDs repeat between computers, so lists key on `PlacedInboxItem.key` and `HomeThreadRow.key`. Mail, calendar, GitHub and GitLab on Home come only from this computer.
- A computer is recognised only by the `installationId` in its profile's `remote-access.json`. Each Nora profile on a machine is a separate computer, and deleting a profile while Nora Relay is on leaves its registration listed as offline (the dev service never expires them). Dev and installed builds use separate account services, so they never list each other. Its name lives on the account and any device can change it; a desktop adopts a new one when it next lists computers (`registeredName`), but a server keeps its old one and gives it again if it is removed and re-added.
- Workspaces are added to another computer through `POST /v1/workspaces` (capability `workspaces.add`, `main/remote-access/workspace-setup/`; git ignores any folder named `workspaces`). A clone runs on that computer and is polled by ID, because the tunnel cuts long requests, and uses that computer's own Git sign-in, never this one's token.
- To see this without a second machine or sign-in, launch a copied `dist` with `electron -r` replacing `createDesktopRemoteRuntimes` by `createRemoteRuntimesService` pointed at a `startRuntimeServer` built from `runtimeFixture` in another process. The fixture's clock stands still, so move it with `setTime` or its rate limits never reset.

### Headless server

- `main/server/cli.ts` is `nora-runtime`. `host.ts` composes the same runtime as `main.ts` through `helpers/workspaceRuntimePorts.ts`, `remote-access/host.ts` and `inbox/storedService.ts`; put anything both need there. It has no workflows, organisations or phone push yet (push needs an account session, which a server never has).
- A server holds no Nora sign-in. The desktop registers it with its own session and passes the tunnel credential through `nora-runtime link` over SSH (`remote-runtimes/linkServer.ts`, contract in `shared/remote-access/serverLink.ts`), so the account Worker needs no changes. The server cannot re-register: its port and installation ID must stay as offered.
- A phone adds a server through a setup (`shared/remote-access/serverSetup.ts`, `apps/remote-worker/src/server-setup/`): the account service gives it a one-time code, the server redeems the code for the same link a desktop would write over SSH, then confirms. Each setup is a Durable Object holding only the code's hash. A server that took its link and never confirmed is checked by the object's alarm and kept only if its tunnel has connected since. `wrangler.jsonc` must declare the object and `SERVER_SETUP_RATE_LIMITER` in every environment, because without the limiter the whole Worker refuses to start.
- `scripts/server/setup.sh` is what joins a server that way, published with each release as `setup-nora-server.sh` beside `nora-server.sha256`, which names the latest package. It runs as a systemd user unit (`nora-server-setup`) so the phone can disconnect, which is why lingering has to be on before it starts, and on a root-only server it makes a `nora` account recognised by its comment field. `--service` and `--releases` point it at stand-ins on 127.0.0.1. To test it for real, mount an overlay over `/`, boot systemd in new pid, mount and cgroup namespaces there, and SSH in.
- `npm run build:server` packs it and `scripts/server/install.sh` installs or updates it as a systemd user service in `~/.nora-server`. The server is bundled with esbuild and installs no npm packages; Node is its only download. A module started by path rather than imported must be listed in both `tsconfig.server.json` and `PROGRAMS` in `scripts/server/bundle.mjs`, which also keeps each module's own `__dirname`. A new package with compiled parts, or one that reads files beside itself, needs handling there or in `nativePackages.mjs`.
- The desktop app carries that package (`dist-server/nora-server-<version>.tar.gz`, inside the asar) and installs it over one SSH connection (`main/remote-runtimes/server-setup/`). `install.sh` prints `[step] text` lines for it. The SSH input stays open after the package: its end means cancelled, up to the switch to the new version. Before switching, the new version's `wait-idle` reads the old one's `execution.sqlite`, because an older server may not know a new control command. macOS tar ignores a leading `./` in names but the server’s GNU tar does not, so try changes to that command on Linux.
- A server also updates itself from the published release (`main/server/selfUpdate.ts` runs its own copy of `setup.sh --update` in a separate systemd unit, because installing restarts the server). The desktop uses that only for a server whose SSH address it does not know. `NORA_SERVER_RELEASES` in the service's environment points it elsewhere.
- An update is offered only when the server's version is lower than the app's, so two development builds with the same version never offer one. `identity` says which server is at an address; `offer` refuses once linked, and must keep doing so, because a failed link takes the server off the account. Removing a server deletes its registration, then unlinks it over SSH only where this computer knows its address, so adding one that still names this account unlinks it first. Uninstalling (`server-setup/uninstall.ts`) deletes the program and keeps `state`, `config`, `projects` and `Personal`, so a reinstall is the same server.
- Versions and updates of Nora and the providers go through one service on each computer (`main/software-updates/`), used by its own window (`software:request`) and by other devices (`POST /v1/software`, capability `software.update`). A client only names providers; `updateMethod.ts` picks the command from where the executable really lives (npm prefix, Homebrew, its own updater), because `npm install -g` over a native install adds a copy nobody runs. Providers outside npm need `releases` in `agentCatalog.ts`, or Nora cannot tell whether they are current; test an updater with no terminal and signed out before trusting it as `selfUpdate`, and use `installer` where that fails (Cursor, Kimi). In the window `logic/software-updates/store.ts` outlives the Settings page, and does a server's providers before Nora there, since updating Nora restarts it. Claude and Codex can also be installed through it (`runtimeProviders.ts`, using Nora's own download), and each check has the runtime offer providers installed by hand since it started. Computers do not announce a new provider, so the store calls `remote.reload` when the installed ones change. `buildProcessEnv` puts its own candidates before any PATH you pass, so prepend to its result instead.
- Re-adding a computer creates a new tunnel, and for a minute or two some Cloudflare locations answer 530 for it while others work. `connectionStatus` therefore shows a recent registration as connecting, not offline.
- node-pty has no Linux prebuild. Release CI compiles one per processor into `server-natives/`; a package built without one refuses to install on that processor. For local builds, copy `pty.node` from a Linux machine's compiled node-pty into `server-natives/linux-x64/` (its glibc then sets the oldest system it runs on). To test an install without touching a real one, run it with `HOME` in a temp folder and a stand-in `systemctl` first in `PATH`.
- Signing in an agent on another computer goes through `POST /v1/agents/accounts` (capability `agents.sign-in`, contract in `shared/remote-access/agentAccounts.ts`). A sign-in is started and then polled by ID, because the tunnel cuts long requests, and runs through the optional `signIn` on the provider adapter; without one the window says to sign in on that computer. Codex must sign in through the app-server Nora keeps using, and Claude through `claude auth login` with the pasted code on stdin. Credentials never leave that computer.

### Codex runtime

- Codex sends `mcpServer/elicitation/request` for its confirmation before any non-read-only MCP tool marked open-world or destructive, and for an MCP server's own forms and sign-in links. `providers/codex/elicitation.ts` maps it through the shared `mapMcpElicitation`; each pending request carries its own `reply` converter (`CodexPendingRequest`). An unhandled method is refused without any UI, which Codex reports as "user rejected MCP tool call". Regenerate Codex's protocol with `codex app-server generate-json-schema --out <dir>` to see which server requests exist.
- A running `codex app-server` never notices a sign-in made outside it: only a new process does (Nora's closes after five idle minutes). `codex login status` only says a login is saved. Ask `account/read` whether it still works.
- The fixture server for adapter tests is `tests/unit/main/execution/fixtures/codexServer.cjs`; add a `NORA_CODEX_FIXTURE_MODE` there to exercise a new native request.

### Provider sign-in

- An account read cannot tell an expired login from a working one, so adapters also report how the latest sign-in started from Nora ended (`login` on the read result, `main/execution/loginAttempts.ts`); `runProviderSignIn` in the window relies on it. Chats have no provider of their own: a bot's signed-out reply fails the chat's run with the `authentication` code, and `logic/signInNeed.ts` finds the provider from the newest failed work thread. Do not add a field to `failureSchema` for it, because released phones reject unknown fields.

- A default provider must be one that is signed in, and only the catalog says so (`canRunThreads`). `shared/conversations/modelDefaults.ts` holds the rule for both sides: `findDefaultProvider` reads catalogs on demand, and the window passes `useUsableProviders` to the synchronous version. Never pick `boot.providers[0]`. A provider the user configured is kept even while signed out.
- To test first-run screens, use an empty `HOME`, a new `NORA_DEV_PROFILE` and stand-in `claude`/`codex` commands first in `PATH`; the real CLIs then read as signed out without touching your accounts.

### Agent settings

- Both `get_settings` and `update_settings` return the same projection in `main/nora-tools/operations/settings.ts`. Keep the nested allowlists in `shared/nora-tools/settings.ts` explicit. The separate agent window bridge (`shared/nora-tools/windowSettings.ts`) must never request integration tokens from renderer storage.

### Chat activity

- A chat's Activity list is derived from timelines on each read, so there are no rows to delete. Clearing stores a per-chat cutoff in `personalization.chatActivityClears`, applied in `logic/chatActivityVisibility.ts`. Do not move it onto the conversation: `headerSchema` is strict and released phones would reject it.

- Direct and group questions belong to the asking work thread. The Inbox delivers them independently of timeline events, so `hooks/useChatTranscript.ts` tracks both. ACP elicitation alone gives the model no callable tool. `AcpAdapter.chatQuestionFor` binds Nora’s MCP `ask_user` to the authenticated thread’s active attempt and reuses `AcpRequests` for answers and cancellation.

- In a DM, `ThreadViewContent.tsx` supplies both `workThreads` (this chat’s descendants) and `botWorkThreads` (the bot’s cross-chat Work list, deliberately excluding the answering tasks). Activity needs the former. Tool history and the original `chatText` are on the child timelines, while the coordinator stores replies and transient waits.

### Nora's chat model

- The direct chat stays on `DIRECT_BINDING`. Its child task runs the model. On follow-ups, `main/bots/direct/binding.ts` applies explicit Nora choices and `worker.ts` passes changes through `startBotAsk` as a context-preserving provider handoff. New-thread defaults alone do not switch open tasks.
- In `personalization.noraChatPermissions`, a missing account preserves an open task’s mode. A saved null policy restores the provider default even on open tasks. Configured bots use a separate automatic default.

### Nora's first-load welcome

- The `welcome-nora` personalization request (`main/personalization/service.ts`) is the single gate: it checks `personalization.noraWelcomedAt`, a runtime and the Personal workspace, saves the time, then `sendChatIntro` (`main/bots/direct/intro.ts`) opens Nora's global direct chat and submits `buildNoraWelcomeInstruction` behind the hidden `BOT_INTRO_MARKER`. The renderer only nudges it through `hooks/useNoraWelcome.ts`.
- A gallery entry's `registration` must match its sign-in server: check the server's OAuth metadata (the `WWW-Authenticate` `resource_metadata` of an unauthenticated MCP `initialize`, then the authorization server's `registration_endpoint`). `dynamic` on a server without one adds a connector that can never sign in ("does not support dynamic client registration"). Some vendors answer 403 to non-browser clients, so verify those by adding them in the app.
- Chat connector cards have two paths. A trailing “Connect <service>” in a reply becomes a gallery setup card via `shared/connectors/chatOffers.ts`. A live `sign_in_connector` call instead waits on `requestConnectorSignIn` in `main/connectors/authPrompts.ts` with both task and parent chat ids. Only the Authorize button invokes OAuth via `registerConnectorAuthPromptIpc`.
- Other devices answer connector prompts and connect services through `POST /v1/connectors` (capability `connectors.manage`, `main/remote-access/connectors/service.ts`); both it and the window's IPC settle prompts through `main/connectors/promptAnswers.ts`. Every OAuth redirect is the loopback listener on the computer, which a phone cannot open, so the user pastes the address the browser ended on and `OAuthCallbackHost.deliver` treats it as that visit, matched by `state`. Never note or log that address: it carries the code. Computers do not announce prompts, so phones poll while a chat is working.
- Nora manages connectors through `list_connectors` / `add_connector` / `sign_in_connector` / `update_connector` / `remove_connector` (`main/nora-tools/operations/connectors.ts`, wrapping `ConnectorService`). Only OAuth servers are added there: API-key servers and gallery entries with `registration: "client"` need secrets that must not pass through chat, so they stay in Settings → MCP Servers. Nora can own routines: `botId: "nora"` resolves through `chatBotFor`, the scheduler's `startThread` dep (wired in `nativeRuntime.ts` through `directWorker`) starts her routine threads as ordinary Nora threads, and `routine*`/`create_routine` default to her when `bot_id` is omitted. A routine owner in the renderer is a `RoutineOwner`, not a `BotDefinition`. Her tool guidance is `NORA_PROACTIVE_GUIDANCE` in `main/nora-tools/runContext.ts`.

### Built-in email connections

- The `nora-mail://` identifiers in `shared/connectors/mail.ts` stay local. Both Home and apps (`main/connectors/toolClient.ts`) and threads (`gateway.ts`) dispatch to `mail/server.ts` after policy checks. Keep their tool definitions aligned with `shared/focus/mail.ts`. Only conversation calls receive the chat draft approval callback. Home and other background callers must never receive it.
- The bundled Softeria CLI has its own credential cache. Keep the per-call profile isolated, keytar off, and the cache filenames in `main/connectors/mail/microsoft.ts` in sync when updating the package.

### Connector confirmations (MCP elicitation)

- Google's hosted Workspace servers (Calendar and others) only ask for confirmation in MCP 2026-07-28, as an `input_required` result (MRTR); in a handshake-era session they refuse `delete_event` or guest invites with a tool error. Runtimes still speak handshake-era versions, so the gateway resends their single `tools/call` / `resources/read` / `prompts/get` per-request (`main/connectors/modern/`), shows each elicitation as a connector prompt in the thread and retries with `inputResponses` and `requestState`. A server that refuses with a non-modern 400/404/405 is remembered per URL and gets the runtime's own request.
- A runtime that already sends 2026-07-28 itself is passed through untouched and answers through its own elicitation path (`providers/*/elicitation.ts`). Both paths share `mapMcpElicitation`, and the connector prompt card reuses `NativeApproval` / `NativeQuestions`, so their props take only the fields they read.

### Connector OAuth clients

- Generated build config (`dist/runtime/*.json`) is located only through `runtimeConfigPath` (`main/helpers/runtimeConfig.ts`), whose `__dirname` depth is pinned by `tests/unit/main/helpers/runtimeConfig.test.ts`; 2.3.0–2.3.2 read `dist/main/runtime/` and silently lost every bundled client. The headless server bundle keeps each module's `__dirname` (`scripts/server/bundle.mjs`) but ships no runtime config, so it reads the environment.
- For gallery entries with `registration: "client"`, `main/connectors/bundledClients.ts` resolves bundled OAuth clients. The renderer uses `needsOwnClient(entry, families)` to decide when to request a user-configured client. Keep credentials out of renderer configuration, examples and logs.
- Google connectors' secrets are strict (`main/connectors/secretProtection.ts`): written only through the keychain-only codec, never as plaintext or under Linux `basic_text`. An unreadable value becomes a per-connector `secretsProblem` and a needed sign-in, not a store failure; with nothing to protect the store keeps an empty value, so adding and signing out work without a keychain.
- Google's MCP servers advertise every scope their tools accept, and the MCP SDK requests all of them whenever a sign-in starts without a scope (any transport-started sign-in). Each Google gallery entry therefore pins `scope` (`GOOGLE_SCOPES` in `shared/connectors/gallery.ts`), and `withProviderAuthorizationParams` (`main/connectors/authorizationParams.ts`) writes it into every Google authorization URL. Per-tool scopes are on `developers.google.com/workspace/<product>/api/reference/mcp/tools_list/<tool>`; tool lists come from an unauthenticated `tools/list`.
- The loopback redirect (`main/connectors/oauthCallback.ts`) is one listener per connector service, keyed by OAuth `state`, so a retry keeps port 47823 instead of racing the previous attempt's shutdown onto a random port. Abort a sign-in with a `ConnectorSignInStopped` reason: the listener lingers after a timeout, replacement or cancel so a late browser tab gets a page saying why.

### Renderer assets

- The app protocol only serves flat filenames in `brand-icons/` and `product-icons/` (see `main/account/assets.ts`). The build copies nested folders too, so check generated URLs with `accountAssetPath` for both account schemes.

### Logo and icons

- Nora's mark is defined once in `shared/brand/noraMark.ts`; the desktop `NoraGlyph` and glass `AppMark`, the mobile `NoraMark` and every generated icon read it. In the desktop app use `AppMark` from 24px up and `NoraGlyph` below, where the glass blurs away; the mobile `NoraMark` switches by itself. After changing it, run `npm run generate:icons`, `npm run generate:installer-splash` and `npm run generate:icons` in `apps/mobile`, and commit the results: only the first is part of `build`. The icon scripts import that TypeScript file directly, which needs Node 22.18 or later.
- `icon.icns` is deliberately different: `noraMacIconSvg` draws a glass head in black and white on Apple's icon grid (a plain outline at 64px and below, where the glass blurs away), because macOS puts icons of any other shape on a grey tile. `icon.png` stays full colour. Electron's `nativeImage` cannot read `.icns`, so the Dock in development, notifications and dialogs use the same artwork from `icon-mac.png`.
- The organisation admin site shows its mark from files: `generate:icons` at the root writes the glass SVGs and tab icon to `apps/org-web/src/assets`, and `NoraMark` picks one by the visitor’s light or dark setting.
- Phone and web app icons are opaque squares from `noraGlassIconSvg`, because each platform crops them. Android shows only the middle two thirds of an adaptive icon, so it has its own `icon-android.png` with a smaller head.
- Images bundled in `apps/mobile` need a plain 1x file: with only an `@2x` one, the web build requests a file that isn't there and the host answers with `index.html`.
- The mobile splash screen's `imageWidth` in `app.json` and the mark's size in `AuthLoading.tsx` must match, or the mark jumps when the app takes over from the splash.

### Development builds

- Compiling the whole app takes about 2.2 GB, more than Node allows by default on GitHub’s macOS machines, so `build` raises the limit. Pull request CI never runs `build` or the packaging, only the release tag does, so run `npm run build && npm run build:server && npx electron-forge package` on Node 22 before tagging.
- `scripts/dev.mjs` forks `scripts/watchMain.mjs` to stage TypeScript output before alias resolution and atomic publication. Concurrent `tsc --watch` and `tsc-alias -w` writes to live `dist` previously left unresolved imports or truncated modules when multiple dev sessions shared a checkout.

### Mobile and web app (`apps/mobile`)

- The client for another machine's runtime (requests, realtime stream, reconnecting, capability checks) is shared with the desktop in `shared/remote-access/client/`, with platform parts injected; `apps/mobile/src/session/createRemoteAccessServices.ts` wires the phone's. Its tests and fixtures are in `tests/unit/shared/remote-access/client/`, because CI does not run the `apps/mobile` tests: run `npx vitest run` and `npx tsc --noEmit` there after changing shared client code.
- Over-the-air updates reach only builds with the same native fingerprint, and changing the app icon, splash image or `app.json` changes it, so a plain `eas update` then reaches nobody. To send the JavaScript anyway, work in a temporary worktree with those files restored from the installed build's commit, check that `npx @expo/fingerprint fingerprint:generate --platform ios` equals that build's runtime version, and publish from there. `src/config/brandImages.ts` also shows `icon-ios.png` in the app, so point it at a copy of the new icon.
- The bottom tabs are `src/app/(tabs)/` with `config/appTabs.ts`: the system bar on phones (`AppTabs.tsx`, expo-router `NativeTabs`), our own on the web (`AppTabs.web.tsx`), none on wide windows, which have the sidebar. They show `useCurrentRuntime()`; Each tab has its own stack (`TabStack.tsx`), and every other page lives in the shared group `(chats,dashboard,directory,inbox,nora)`, so it opens inside the current tab with the bar still showing. A page opened from a web address goes to the first group by name, hence `chats` for Threads and `directory` for Bots. The system bar's icons are bundled images from `generate:icons` (`config/tabImages.ts`), never `VectorIcon`: those are drawn while the app starts, and a selected icon arriving before the plain one is a fatal error. It only showed when starting already signed in, so before a TestFlight build, run a Release build and restart it signed in. iPhones fold a sixth tab into "More", so Settings is a page, not a tab. Nora's tab swaps between starting her chat and the chat itself in place (`NoraChatScreen`), because replacing a tab's first page with a route would leave the tab without her. Metro must be restarted after renaming these folders. Inside a tab the safe area includes the bar, so anything covering the whole window uses `useWindowInsets`.
- Floating controls are drawn with `Glass` / `GlassButton` (`src/components/common/`): Liquid Glass on iOS 26, CSS frosting on the web, a fill elsewhere. Dim a control's content, never the glass, because iOS stops drawing it in a see-through view. Chats scroll behind the top bar through `useChatBarOverlap`; pass it any new notice placed between the two. They also scroll behind the message box, which `DockedArea` floats over them and measures; leave that space as content (the list's footer), because browsers don't report a padding change as a new content size and the chat stops following the newest message. `expo-glass-effect` also comes with expo-router, so upgrading it changes the native fingerprint.
- Menus opened by a button go through `OptionsMenu` (or `ComputerMenu`): an action sheet on the web and Android, Apple's own menu in the `.ios.tsx` version through `@expo/ui`. `NativeMenu` lays a clear SwiftUI menu over our button instead of hosting the button inside it, because hosted content ignores the widths around it (titles stop truncating, rows stop filling) and a `Host` with no size stretches over the screen. New menu icons need an entry in `config/menuSymbols.ts`. Long-press menus on list rows stay action sheets, to avoid a SwiftUI host per row. `pod install` fails unless `LANG` is a UTF-8 locale.
- A local `apps/mobile/ios` is generated, ignored by git and never refreshed by Xcode builds, so a new icon, splash image or `app.json` setting is missing until `npx expo prebuild --platform ios --no-install` and `pod install` run again. That can recreate the folder, dropping `.xcode.env.local`.
- Adding a server runs in `src/server-setup/addServer.ts`, kept in the signed-in services so it outlives its screen. Over SSH it runs `setup.sh --check`, then `--detach` with the code on the input, and from there only reads the setup from the account service. The SSH library (`src/platform/ssh.ts`, null on the web) is loaded on first use because 32-bit Android has no native half. Its connect timeout includes the fingerprint question, so the first connection is always refused, the person is asked, and a second one is made. A server with an expired password runs nothing but `passwd`, and only in a terminal (`expiredPassword.ts`). To test it for real, give `createAddServer` an `ssh2` client in Node against the systemd rig described under Headless server.
- Don't put a button inside a `ListRow`: a screen reader treats the row as one element and never reaches it. Make the row itself the action, with `value` naming it.
- Demo mode (sign-in screen → "explore the demo") exercises every screen offline from `src/demo/`; it returns no older history, so paging needs a patched `timeline`. A page reload leaves demo mode. The strip's connection picker breaks the demo computer: `src/demo/transport.ts` fakes only requests and the socket, so the real session, reconnect and error code runs. What screens show while disconnected is decided in `src/state/connectionHealth.ts`. `CI=1 expo start` disables file watching and silently serves old code.
- `hooks/useChatScroll.ts`: web and native keep the reading position differently when older messages load. Virtualisation is off on web because estimated row heights make the correction drift, and `FlatList.scrollToEnd` stops short of the content's padding and gaps.
- Bot faces on phones use the desktop's geometry (`shared/bots/avatar/`) through `react-native-svg`. The remote API's response schemas are strict, so an already-shipped phone rejects any new field: add fields only behind a request the new client makes (as `GET /v1/bots?include=lastMessage` does) or a new capability and route.
- Nora is not in the bot settings: `main/remote-access/http/botChats.ts` puts `NORA_CHAT` at the head of the phone's bot list. On phones draw any chat partner with `SpeakerAvatar` (Nora wears the app's mark), and keep `BotAvatar` for the bot editor.
- A bot profile's routines and notification switch use `shared/remote-access/botProfile.ts`. Muted bots live in `phone-muted-bots.json` in the state directory, not in app settings; `main/inbox/phoneMutedBots.ts` finds an item's bot through its parent chats, because a bot's work threads need not carry the bot themselves.
- Diffs already reach phones inside `changes` and `review` timeline items; no separate endpoint is needed. The desktop's "Settle" is "Archive" on phones (`conversations.update`), and it refuses while work is running.
- A bot chat's own run holds no tool calls: they are on the child work thread, which `useChatWork` follows to describe what the bot is doing. In bubbles sized by their contents, native layout gives `flex: 1` text almost no width and grows the bubble to thousands of points, and a table stretches it past the screen: use `flexShrink: 1`, and a definite width when `hasSidewaysContent`.
