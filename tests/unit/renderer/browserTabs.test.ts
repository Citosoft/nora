import { shouldAutoOpenDetectedLocalUrl } from "@/components/app/logic/browserTabs";
import type { WorkspaceFramework } from "@shared/appTypes";
import assert from "node:assert/strict";
import test from "node:test";

const ELECTRON_FRAMEWORK: WorkspaceFramework = {
  id: "electron",
  label: "Electron",
  logoUrl: "https://cdn.simpleicons.org/electron",
  version: "^35.0.0"
};

const VITE_FRAMEWORK: WorkspaceFramework = {
  id: "vite",
  label: "Vite",
  logoUrl: "https://cdn.simpleicons.org/vite",
  version: "^6.0.0"
};

test("shouldAutoOpenDetectedLocalUrl returns false for Electron workspaces", () => {
  assert.equal(
    shouldAutoOpenDetectedLocalUrl({
      framework: ELECTRON_FRAMEWORK,
      command: "npm run dev"
    }),
    false
  );
  assert.equal(
    shouldAutoOpenDetectedLocalUrl({
      framework: ELECTRON_FRAMEWORK,
      command: "",
      activeCommand: "npm run dev"
    }),
    false
  );
});

test("shouldAutoOpenDetectedLocalUrl returns false for Electron terminal commands even without framework metadata", () => {
  assert.equal(
    shouldAutoOpenDetectedLocalUrl({
      framework: null,
      command: "electron ."
    }),
    false
  );
  assert.equal(
    shouldAutoOpenDetectedLocalUrl({
      framework: null,
      command: "",
      activeCommand: "npx electron-forge start"
    }),
    false
  );
  assert.equal(
    shouldAutoOpenDetectedLocalUrl({
      framework: VITE_FRAMEWORK,
      command: "",
      activeCommand: "npm run dev:electron"
    }),
    false
  );
  assert.equal(
    shouldAutoOpenDetectedLocalUrl({
      framework: null,
      command: "electron-vite dev"
    }),
    false
  );
});

test("shouldAutoOpenDetectedLocalUrl returns true for web frameworks and standard dev commands", () => {
  assert.equal(
    shouldAutoOpenDetectedLocalUrl({
      framework: VITE_FRAMEWORK,
      command: "npm run dev"
    }),
    true
  );
  assert.equal(
    shouldAutoOpenDetectedLocalUrl({
      framework: null,
      command: "",
      activeCommand: "pnpm dev"
    }),
    true
  );
});
