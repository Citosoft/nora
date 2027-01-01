import { basename } from "node:path";
import { ExecutionCommandError } from "@main/execution/errors";
import { idleCompactionModeSchema, roleSelectionSchema, threadModelDefaultSchema, threadPreferencesPatchSchema } from "@shared/personalization/contracts";
import type { NativeBoot, NativeProvider, PersonalizationRequest } from "@shared/ipc/types/personalizationGateway.types";
import type { WorkspaceCatalog, PersonalizationSettings } from "@main/types/personalization/services.types";
import type { PersonalizationServiceOptions } from "@main/types/personalization/runtime.types";
import { applyBotRequest, isBotRequest } from "@main/bots/botRequests";
import { withFavoriteModel } from "@shared/personalization/favoriteModels";
import { noraToolsStatus } from "@shared/nora-tools/catalog";
import { noraChatModel } from "@shared/bots/noraChat";
import { canRunThreads, findDefaultProvider, sameProviderInstance } from "@shared/conversations/modelDefaults";
import type { ProviderCatalogResult } from "@shared/types/provider/catalog.types";
import type { WorkspaceRef } from "@shared/types/conversation/contracts.types";

export class PersonalizationService {
  private pending = Promise.resolve();
  private providers: readonly NativeProvider[];
  private readonly listeners = new Set<(state: NativeBoot) => void>();
  constructor(private readonly settings: PersonalizationSettings, private readonly catalog: WorkspaceCatalog,
    private readonly options: PersonalizationServiceOptions) { this.providers = options.providers; }

  state(): NativeBoot {
    return { environmentId: this.options.environmentId, cursor: this.options.cursor(), personalization: structuredClone(this.settings.read().personalization),
      workspaces: this.catalog.list(), providers: this.providers.map((provider: NativeProvider) => ({ ...provider })),
      sharedBots: this.options.bots?.list() ?? [], noraTools: noraToolsStatus(this.options.noraToolsRunning?.() ? "running" : "idle") };
  }

  /** Every applied change, including ones made from a thread's tools rather than the window. */
  subscribe(listener: (state: NativeBoot) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  /** Registers a project's current worktrees as checkouts of its workspace, publishing when they changed. */
  async syncCheckouts(projectId: string): Promise<void> {
    if (!this.options.projectCheckouts) return;
    if (await this.catalog.setProjectCheckouts(projectId, this.options.projectCheckouts(projectId))) this.publish();
  }

  /** Pushes the current state for changes that did not come through a request, such as the tool server starting. */
  publish(): void {
    const state = this.state();
    for (const listener of this.listeners) listener(state);
  }

  request(input: PersonalizationRequest): Promise<NativeBoot> {
    // Downloads must not hold up unrelated settings and workspace requests.
    if (input.kind === "install-provider") {
      if (!this.options.installProvider) return Promise.reject(new Error("Installation unavailable"));
      return this.options.installProvider(input.provider).then(() => this.request({ kind: "refresh-providers" }));
    }
    return this.enqueue(() => this.apply(input));
  }

  /** Offers a folder as a workspace without opening it, and returns the workspace's ID. */
  async addFolder(path: string): Promise<string> {
    let id = "";
    await this.enqueue(async () => {
      id = (await this.catalog.addFolder(path, basename(path) || path)).id;
      await this.options.bots?.refresh(this.catalog.list());
      return this.state();
    });
    return id;
  }

  /** The provider Nora's chat starts work on, and what it offers. */
  private async noraChat(workspace: WorkspaceRef): Promise<{ provider: NativeProvider; catalog: ProviderCatalogResult | undefined } | null> {
    const read = (entry: NativeProvider) => this.options.providerCatalog?.(entry.kind, entry.instanceId, workspace);
    const provider = await findDefaultProvider(this.providers, noraChatModel(this.settings.read().personalization), async (entry) => {
      const result = await read(entry);
      return !!result && canRunThreads(result);
    });
    return provider && { provider, catalog: await read(provider) };
  }

  /** One change at a time, each announced once it has finished. */
  private enqueue(change: () => Promise<NativeBoot>): Promise<NativeBoot> {
    const result = this.pending.then(change).then((state) => {
      for (const listener of this.listeners) listener(state);
      return state;
    });
    this.pending = result.then(() => {}, () => {});
    return result;
  }

  private async apply(input: PersonalizationRequest): Promise<NativeBoot> {
    if (isBotRequest(input)) {
      if (!this.options.bots) throw new Error("Bots are unavailable in this environment");
      await applyBotRequest(input, this.settings, {
        workspaces: () => this.catalog.list(),
        library: this.options.bots,
        createRoutines: this.options.createRoutines,
        onBotCreated: this.options.onBotCreated,
        botsPaused: this.options.botsPaused,
        ...(this.options.botHome ? { botHome: this.options.botHome } : {})
      });
      return this.state();
    }
    switch (input.kind) {
      case "set-thread-preferences": {
        const patch = threadPreferencesPatchSchema.parse(input.patch);
        await this.settings.update((current) => ({ ...current, personalization: { ...current.personalization,
          threads: { ...current.personalization.threads, ...patch } } }));
        break;
      }
      case "clear-chat-activity": {
        const { conversationId, through } = input;
        await this.settings.update((current) => {
          const clears = current.personalization.chatActivityClears;
          const previous = clears?.[conversationId];
          // Another window may have cleared further already; a clear never brings entries back.
          if (previous && Date.parse(previous) >= Date.parse(through)) return current;
          return { ...current, personalization: { ...current.personalization, chatActivityClears: { ...clears, [conversationId]: through } } };
        });
        break;
      }
      case "set-idle-compaction": {
        const idleCompaction = idleCompactionModeSchema.parse(input.mode);
        await this.settings.update((current) => ({ ...current, personalization: { ...current.personalization, idleCompaction } }));
        break;
      }
      case "boot": await this.options.bots?.refresh(this.catalog.list()); break;
      case "refresh-providers":
        if (this.options.refreshProviders) this.providers = await this.options.refreshProviders();
        break;
      case "onboard": {
        const role = roleSelectionSchema.parse(input.role);
        // Durable workspace first: failure must leave first-run selection retryable.
        const personal = await this.catalog.ensurePersonal();
        await this.options.activateWorkspace?.(personal.workspace.path);
        await this.settings.update((current) => ({ ...current, personalization: { ...current.personalization, defaultRole: role } }));
        break;
      }
      case "welcome-nora": {
        const { personalization } = this.settings.read();
        const personal = this.catalog.list().find((entry) => entry.kind === "personal" && entry.workspace.environmentId === this.options.environmentId);
        // These guards keep the greeting for a moment she can answer: no Personal workspace or signed-in runtime yet means it is asked for again.
        if (personalization.noraWelcomedAt || !personal || !this.options.welcomeNora) break;
        const catalog = (await this.noraChat(personal.workspace))?.catalog;
        if (!catalog || !canRunThreads(catalog)) break;
        await this.settings.update((current) => ({ ...current, personalization: { ...current.personalization, noraWelcomedAt: new Date().toISOString() } }));
        this.options.welcomeNora(personal);
        break;
      }
      case "set-role": {
        if (!input.workspaceId && !input.role) throw new Error("Choose an app default role");
        if (input.workspaceId && !this.catalog.list().some((entry) => entry.id === input.workspaceId)) throw new Error("Select an existing workspace");
        await this.settings.update((current) => {
          const personalization = structuredClone(current.personalization);
          if (input.workspaceId) {
            if (input.role) personalization.workspaceRoles[input.workspaceId] = roleSelectionSchema.parse(input.role);
            else delete personalization.workspaceRoles[input.workspaceId];
          } else personalization.defaultRole = roleSelectionSchema.parse(input.role);
          return { ...current, personalization };
        });
        break;
      }
      case "set-nora-chat-permission": {
        const { permission } = input;
        const workspace = this.catalog.list().find(entry => entry.id === input.workspaceId);
        const chat = workspace && await this.noraChat(workspace.workspace);
        if (!chat || !sameProviderInstance(chat.provider, permission)) {
          throw new Error("Nora’s chat provider changed. Choose the approval mode again.");
        }
        if (permission.policyId !== null) {
          const result = chat.catalog;
          if (result?.status !== "available" || !result.catalog.policies.some(policy => policy.id === permission.policyId)) {
            throw new Error("This approval mode is no longer available for Nora’s chat.");
          }
        }
        await this.settings.update(current => {
          const { personalization } = current;
          const others = (personalization.noraChatPermissions ?? []).filter(entry => !sameProviderInstance(entry, permission));
          return { ...current, personalization: { ...personalization, noraChatPermissions: [...others, permission] } };
        });
        break;
      }
      case "set-thread-model": {
        const model = input.model ? threadModelDefaultSchema.parse(input.model) : null;
        const key = input.target === "nora-chat" ? "noraChatModel" : "threadModel";
        await this.settings.update((current) => {
          const personalization = structuredClone(current.personalization);
          if (model) personalization[key] = model;
          else delete personalization[key];
          return { ...current, personalization };
        });
        break;
      }
      case "set-favorite-model": {
        const model = threadModelDefaultSchema.parse(input.model);
        await this.settings.update((current) => {
          const personalization = structuredClone(current.personalization);
          const favorites = withFavoriteModel(personalization.favoriteModels ?? [], model, input.favorite);
          if (favorites.length) personalization.favoriteModels = favorites;
          else delete personalization.favoriteModels;
          return { ...current, personalization };
        });
        break;
      }
      case "add-workspace": {
        const folder = await this.options.chooseFolder();
        if (folder) await this.catalog.addFolder(folder.path, folder.name);
        await this.options.bots?.refresh(this.catalog.list());
        break;
      }
      case "register-workspace": {
        const project = this.options.resolveProject?.(input.projectId);
        if (!project) throw new ExecutionCommandError("unavailable", "This workspace is unavailable on the local execution host.");
        await this.catalog.bindProject(input.projectId, project.path, project.name);
        await this.syncCheckouts(input.projectId);
        await this.options.bots?.refresh(this.catalog.list());
        break;
      }
      case "sync-checkouts": await this.syncCheckouts(input.projectId); break;
      case "open-workspace-folder": {
        const workspace = this.catalog.list().find((entry) => entry.id === input.workspaceId);
        if (!workspace) throw new Error("Select an existing workspace");
        await this.options.openFolder(workspace.workspace.path);
        break;
      }
    }
    return this.state();
  }
}
