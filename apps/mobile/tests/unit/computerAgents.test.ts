import { describe, expect, it } from "vitest";
import { agentUpdateLabel, readComputerAgents } from "@/state/computerAgents";
import type { ProviderSoftware, Software } from "@shared/types/software-updates/software.types";

const provider = (id: string, installed: boolean, update: ProviderSoftware["update"]): ProviderSoftware => ({ id, label: id, installed, version: null, latest: "2.0.0", update });
const software = (providers: ProviderSoftware[], status: "available" | "downloading" = "available"): Software => ({ checkedAt: "2026-11-01T09:00:00.000Z", providers, app: { version: "2.5.0", latest: "2.6.0", status, releaseUrl: null } });

describe("agents on a computer", () => {
  it("separates installed agents from ones Nora can install, and drops ones it cannot run", () => {
    const view = readComputerAgents(software([provider("claude", true, { status: "current" }), provider("codex", false, { status: "not-installed" }),
      provider("goose", false, { status: "manual", reason: "Install it there." }), provider("something-new", true, { status: "current" })]));
    expect(view.installed.map(({ kind }) => kind)).toEqual(["claude"]);
    expect(view.installable.map(({ kind }) => kind)).toEqual(["codex"]);
    expect(view).toMatchObject({ working: false, canUpdateApp: true });
  });
  it("holds Nora's own update back while an agent is being installed", () => {
    const view = readComputerAgents(software([provider("codex", false, { status: "updating" })]));
    expect(view).toMatchObject({ working: true, canUpdateApp: false });
    expect(agentUpdateLabel(view.installable[0]!, false)).toBe("Installing…");
  });
  it("follows Nora's own update", () => { expect(readComputerAgents(software([], "downloading"))).toMatchObject({ working: true, canUpdateApp: false }); });
});
