import { describe, expect, it } from "vitest";
import { botDefinitionsRequestSchema } from "@shared/remote-access/botDefinitions";
import type { BotDefinition } from "@shared/types/bots/bots.types";
import { routes } from "@/navigation/routes";
import { botBindingFrom, editBotDraft, findEditableBot, newBotDraft, parseBotDirectoryIntent, pickerBinding, sameBotBinding, saveBotWithModel } from "@/state/botSettings";
import { notifyBotsChanged, subscribeToBotChanges } from "@/state/botSettingsChanges";

const global: BotDefinition = { id: "reviewer", name: "Reviewer", role: "Review code", instructions: "Check for bugs", avatar: { seed: 8, palette: "teal" },
  revision: 4, scope: { kind: "global" }, binding: { kind: "codex", instanceId: "codex", model: "test", reasoning: null, permissionPolicy: null } };
const shared: BotDefinition = { ...global, name: "Shared", scope: { kind: "workspace", workspaceId: "work/one", storage: "shared" } };
const privateBot: BotDefinition = { ...shared, name: "Private override", scope: { kind: "workspace", workspaceId: "work/one", storage: "private" } };

const intentFromHref = (href: string) => {
  const url = new URL(href, "https://nora.test");
  return parseBotDirectoryIntent(url.searchParams.get("create") ?? "", url.searchParams.get("workspaceId") ?? "");
};

describe("direct bot management entry points", () => {
  it("names the bot's workspace in its profile address, so a global bot with the same id is not confused with it", () => {
    expect(routes.botProfile("my computer", shared.id, shared.scope)).toBe("/runtimes/my%20computer/bot-profile/reviewer?workspaceId=work%2Fone");
    expect(routes.botProfile("my computer", global.id, global.scope)).toBe("/runtimes/my%20computer/bot-profile/reviewer");
  });

  it("uses the effective private override for sidebar edits regardless of catalog ordering", () => {
    expect(findEditableBot([global, shared, privateBot], "reviewer", { kind: "workspace", workspaceId: "work/one" })).toBe(privateBot);
    expect(findEditableBot([privateBot, shared, global], "reviewer", { kind: "global" })).toBe(global);
    expect(findEditableBot([global, shared], "reviewer", { kind: "workspace", workspaceId: "work/one" })).toBe(shared);
    expect(findEditableBot([global], "reviewer", { kind: "workspace", workspaceId: "work/one" })).toBeNull();
  });

  it("creates private bots in the selected workspace and global bots when all workspaces are selected", () => {
    expect(intentFromHref(routes.createBot("rt", "work/one"))).toEqual({ kind: "create", workspaceId: "work/one" });
    expect(newBotDraft("unique-id", 42, "work/one").scope).toEqual({ kind: "workspace", workspaceId: "work/one", storage: "private" });
    expect(intentFromHref(routes.createBot("rt"))).toEqual({ kind: "create", workspaceId: null });
    expect(newBotDraft("unique-id", 42).scope).toEqual({ kind: "global" });
    expect(intentFromHref(routes.bots("rt"))).toEqual({ kind: "list" });
  });

  it("keeps the bot's identity, avatar and revision when editing from a shortcut", () => {
    const draft = editBotDraft(privateBot);
    expect(draft.id).toBe(privateBot.id);
    expect(draft.avatar).toEqual(privateBot.avatar);
    expect(draft.scope).toEqual(privateBot.scope);
    expect(draft.revision).toBe(privateBot.revision);
    expect(draft.instructions).toBe(privateBot.instructions);
  });
});

describe("changing a bot's model", () => {
  const picked = (changes: Partial<ReturnType<typeof pickerBinding>>) => botBindingFrom(global.binding, { ...pickerBinding(global.binding), ...changes });

  it("keeps the agent's default permissions until the user picks some", () => {
    expect(picked({ model: "better", permissionPolicy: "ask" })).toEqual({ ...global.binding, model: "better" });
    expect(picked({ permissionPolicy: "full" })).toEqual({ ...global.binding, permissionPolicy: "full" });
    expect(picked({ kind: "claude", instanceId: "claude", model: "opus", permissionPolicy: "ask", connection: "subscription", subagentModel: "small" }))
      .toEqual({ kind: "claude", instanceId: "claude", model: "opus", reasoning: null, permissionPolicy: "ask" });
  });

  it("knows when nothing changed", () => {
    expect(sameBotBinding(global.binding, picked({}))).toBe(true);
    expect(sameBotBinding(global.binding, picked({ reasoning: "high" }))).toBe(false);
    expect(sameBotBinding(null, global.binding)).toBe(false);
  });

  it("saves every setting the phone does not show as it was", () => {
    const full: BotDefinition = { ...global, routineBinding: { ...global.binding, model: "small" } };
    const binding = picked({ model: "better" });
    expect(saveBotWithModel({ ...editBotDraft(full), name: "Renamed" }, full, binding)).toEqual({ kind: "save", bot: { ...full, name: "Renamed", binding },
      previousScope: full.scope, seedBootstrap: false });
    expect(botDefinitionsRequestSchema.safeParse(saveBotWithModel({ ...newBotDraft("new", 1), name: "New" }, null, binding)).success).toBe(true);
  });
});

describe("refreshing mounted bot lists after a save", () => {
  it("refreshes only the affected computer and removes subscriptions cleanly", () => {
    const calls: string[] = [];
    const offFirst = subscribeToBotChanges("first", () => calls.push("first"));
    const offSecond = subscribeToBotChanges("second", () => calls.push("second"));
    const offOther = subscribeToBotChanges("first", () => calls.push("other first listener"));
    notifyBotsChanged("first");
    expect(calls).toEqual(["first", "other first listener"]);
    offFirst(); offOther();
    notifyBotsChanged("first");
    notifyBotsChanged("second");
    expect(calls).toEqual(["first", "other first listener", "second"]);
    offSecond();
    notifyBotsChanged("second");
    expect(calls).toHaveLength(3);
  });
});
