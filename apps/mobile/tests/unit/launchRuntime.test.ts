import { describe, expect, it } from "vitest";
import type { RuntimeDirectoryEntry } from "@shared/types/remote-access/directory.types";
import { launchRuntime } from "@/state/launchRuntime";

const runtimes = ["mac", "studio"].map((installationId) => ({ installationId, name: installationId }) as RuntimeDirectoryEntry);
const opened = (defaultRuntimeId: string | null, lastRuntimeId: string | null) => launchRuntime(runtimes, { defaultRuntimeId, lastRuntimeId })?.installationId;

describe("launch computer", () => {
  it("prefers the chosen computer, then the last used, then the first, ignoring ones no longer linked", () => {
    expect(opened("studio", "mac")).toBe("studio");
    expect(opened(null, "studio")).toBe("studio");
    expect(opened("gone", "studio")).toBe("studio");
    expect(opened("gone", "gone")).toBe("mac");
    expect(launchRuntime([], { defaultRuntimeId: null, lastRuntimeId: "mac" })).toBeNull();
  });
});
