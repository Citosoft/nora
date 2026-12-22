import { describe, expect, it } from "vitest";
import type { RemoteBot } from "@shared/types/remote-access/runtimeApi.types";
import { botCards } from "@/state/botCards";
import { botDirectoryView, unreadBelow } from "@/state/botDirectory";

const bot = (id: string, role = ""): RemoteBot => ({ id, name: id, role, avatar: { seed: 1 }, scope: { kind: "global" }, chatConversationId: `${id}-chat`, lastMessage: null });
const cards = botCards([bot("nora", "Your app assistant"), bot("mira", "Customer support"), bot("otis", "Social posts"), bot("pip", "Bookkeeping")], []);
const names = (list: typeof cards) => list.map((card) => card.bot.id);

describe("bot list", () => {
  it("sets Nora apart, except in search results", () => {
    const { assistant, rows } = botDirectoryView(cards, " ");
    expect([assistant?.bot.id, names(rows)]).toEqual(["nora", ["mira", "otis", "pip"]]);
    const found = botDirectoryView(cards, "assistant app");
    expect([found.assistant, names(found.rows)]).toEqual([null, ["nora"]]);
    expect(names(botDirectoryView(cards, "nobody").rows)).toEqual([]);
  });

  it("counts only the unread chats that are out of sight", () => {
    const { rows } = botDirectoryView(cards, "");
    const unread = new Set(["mira-chat", "pip-chat", "nora-chat"]);
    expect(unreadBelow(rows, unread, 74, 150)).toEqual([2]);
    expect(unreadBelow(rows, unread, 74, 222)).toEqual([]);
  });
});
