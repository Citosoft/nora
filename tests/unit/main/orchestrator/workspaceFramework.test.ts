import { detectWorkspaceFramework } from "@main/orchestrator/workspaceFramework";
import type { WorkspaceTarget } from "@main/types/internal.types";
import assert from "node:assert/strict";
import test from "node:test";

const TARGET: WorkspaceTarget = {
  path: "/workspace/demo",
  location: { kind: "local" }
};

function readPackageJson(pkg: Record<string, unknown>) {
  return async () => JSON.stringify(pkg);
}

test("detectWorkspaceFramework prefers Electron over embedded web frameworks", async () => {
  const framework = await detectWorkspaceFramework(
    TARGET,
    readPackageJson({
      dependencies: {
        next: "^15.0.0",
        react: "^19.0.0"
      },
      devDependencies: {
        electron: "^35.0.0",
        vite: "^6.0.0"
      }
    })
  );

  assert.equal(framework?.id, "electron");
  assert.equal(framework?.label, "Electron");
  assert.equal(framework?.version, "^35.0.0");
});

test("detectWorkspaceFramework detects electron-vite and @electron-forge/cli as Electron", async () => {
  const electronVite = await detectWorkspaceFramework(
    TARGET,
    readPackageJson({
      devDependencies: {
        "electron-vite": "^3.0.0",
        vite: "^6.0.0"
      }
    })
  );
  assert.equal(electronVite?.id, "electron");

  const electronForge = await detectWorkspaceFramework(
    TARGET,
    readPackageJson({
      devDependencies: {
        "@electron-forge/cli": "^7.0.0",
        astro: "^5.0.0"
      }
    })
  );
  assert.equal(electronForge?.id, "electron");
});

test("detectWorkspaceFramework still detects web frameworks when Electron is absent", async () => {
  const nextApp = await detectWorkspaceFramework(
    TARGET,
    readPackageJson({
      dependencies: {
        next: "^15.0.0",
        react: "^19.0.0"
      }
    })
  );
  assert.equal(nextApp?.id, "nextjs");

  const viteApp = await detectWorkspaceFramework(
    TARGET,
    readPackageJson({
      devDependencies: {
        vite: "^6.0.0"
      }
    })
  );
  assert.equal(viteApp?.id, "vite");
});
