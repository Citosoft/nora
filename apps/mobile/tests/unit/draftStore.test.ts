import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDraftStore, draftKeys } from "@/drafts/draftStore";
import { createMemoryStorage } from "@/demo/memoryStorage";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("draft store", () => {
  it("keeps each chat's text across launches and forgets it once sent", async () => {
    const storage = createMemoryStorage();
    const first = createDraftStore(storage);
    first.set(draftKeys.chat("mac", "a"), "half a thought");
    first.set(draftKeys.newChat("mac"), "new idea");
    await vi.advanceTimersByTimeAsync(500);
    const second = createDraftStore(storage);
    await second.load();
    expect(second.get(draftKeys.chat("mac", "a"))).toBe("half a thought");
    second.set(draftKeys.newChat("mac"), "");
    await vi.advanceTimersByTimeAsync(500);
    const third = createDraftStore(storage);
    await third.load();
    expect([third.get(draftKeys.newChat("mac")), third.get(draftKeys.chat("mac", "a"))]).toEqual(["", "half a thought"]);
  });

  it("never lets a slow load overwrite what was typed or cleared meanwhile", async () => {
    const storage = createMemoryStorage();
    const before = createDraftStore(storage);
    before.set("typed", "old"); before.set("cleared", "old");
    await vi.advanceTimersByTimeAsync(500);
    const store = createDraftStore(storage);
    store.set("typed", "new"); store.set("cleared", "");
    await store.load();
    expect([store.get("typed"), store.get("cleared")]).toEqual(["new", ""]);
  });

  it("survives corrupt storage and clears everything on sign-out", async () => {
    const storage = createMemoryStorage();
    await storage.setItem("nora.drafts.v1", "{not json");
    const store = createDraftStore(storage);
    await store.load();
    store.set("a", "text");
    await store.clear();
    expect(store.get("a")).toBe("");
    await vi.advanceTimersByTimeAsync(500);
    expect(await storage.getItem("nora.drafts.v1")).toBeNull();
  });
});
