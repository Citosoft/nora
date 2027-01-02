import { describe, expect, it } from "vitest";
import type { RemoteConnectorsResponse } from "@shared/types/remote-access/connectors.types";
import { createDemoRuntime } from "@/demo/runtime";
import { connectionOf, connectorPollDelay, promptsFor } from "@/state/connectors";

const connector = { id: "00000000-0000-4000-8000-000000000001", name: "Notion", serverName: "notion", galleryId: "notion", status: "needs-auth", message: null, canSignIn: true } as const;
const state = (overrides: Partial<RemoteConnectorsResponse> = {}): RemoteConnectorsResponse => ({ prompts: [], connectors: [connector], signIns: [], ...overrides });

describe("connectors in a chat", () => {
  it("shows a chat the prompts of its bots' own threads and no one else's", () => {
    const prompt = { id: "ask", conversationIds: ["worker", "chat"], connectorId: connector.id, connectorName: "Notion", serverName: "notion", createdAt: "2026-11-16T10:00:00Z" };
    const asked = state({ prompts: [prompt] });
    expect(promptsFor(asked, "chat")).toEqual([prompt]);
    expect(promptsFor(asked, "another")).toEqual([]);
    expect(promptsFor(null, "chat")).toEqual([]);
  });
  it("finds a service by its connector or its place in the gallery", () => {
    const signIn = { status: "waiting", url: "https://auth.example.com/" } as const;
    const waiting = state({ signIns: [{ connectorId: connector.id, state: signIn }] });
    expect(connectionOf(waiting, { kind: "service", galleryId: "notion" })).toEqual({ connector, signIn });
    expect(connectionOf(waiting, { kind: "connector", connectorId: connector.id })).toEqual({ connector, signIn });
    expect(connectionOf(waiting, { kind: "service", galleryId: "linear" })).toEqual({ connector: null, signIn: null });
  });
  it("asks the computer again only while something is expected", () => {
    const signingIn = (status: "starting" | "checking") => state({ signIns: [{ connectorId: connector.id, state: { status } }] });
    expect(connectorPollDelay(state(), false)).toBeNull();
    expect(connectorPollDelay(state({ signIns: [{ connectorId: connector.id, state: { status: "failed", message: "No" } }] }), false)).toBeNull();
    expect(connectorPollDelay(null, true)).toBe(4_000);
    expect(connectorPollDelay(signingIn("starting"), false)).toBe(1_000);
    expect(connectorPollDelay(signingIn("checking"), true)).toBe(1_000);
  });
  it("lets the demo send its draft and connect a service", async () => {
    const { client, dispose } = createDemoRuntime();
    const draft = promptsFor(await client.connectors({ kind: "list" }), "demo-mira")[0];
    expect(draft?.mailDraft?.subject).toBe("Your refund");
    expect((await client.connectors({ kind: "answer", answer: { kind: "send-email", promptId: draft?.id ?? "" } })).prompts).toEqual([]);
    expect(connectionOf(await client.connectors({ kind: "connect", galleryId: "notion" }), { kind: "service", galleryId: "notion" }).connector?.status).toBe("connected");
    dispose();
  });
});
