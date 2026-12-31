import { expect, it } from "vitest";
import { demoProviderOptions } from "@/demo/providerOptions";
import { createRuntimeClient } from "@shared/remote-access/client/runtimeClient";
import type { FetchLike } from "@shared/types/remote-access/client/http.types";
import { fakeFetch, json } from "../../../../tests/unit/shared/remote-access/client/fixtures/fakeFetch";

const runtime = (fetch: FetchLike) => createRuntimeClient({ hostname: "abc123.remote.withnora.run", fetch, timeoutMs: 50, commandTimeoutMs: 50, getToken: async () => "token" });

it("keeps the demo model catalog valid for the real client", async () => {
  const { fetch, calls } = fakeFetch(() => json(200, demoProviderOptions));
  expect(await runtime(fetch).providerOptions("project / one")).toEqual(demoProviderOptions);
  expect(new URL(calls[0]!.url).pathname).toBe("/v1/provider-options");
  expect(new URL(calls[0]!.url).searchParams.get("projectId")).toBe("project / one");
});
