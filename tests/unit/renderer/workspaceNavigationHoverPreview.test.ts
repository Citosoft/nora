import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isHoverPreviewMatchingActiveView,
  isSameSidebarHoverPreview,
  resolveSidebarHoverPreviewView
} from "@/components/app/logic/workspace-navigation/hoverPreview";
import { parseSidebarPreferences } from "@/components/app/logic/workspace-navigation/preferences";
import { scrambleTextFrame } from "@/components/app/logic/workspace-navigation/textScramble";
import type { SidebarHoverPreviewTarget } from "@/components/app/types/sidebarNavigation.types";

test("resolveSidebarHoverPreviewView resolves sidebar modes regardless of workspace and scopes tools to the active workspace", () => {
  assert.equal(resolveSidebarHoverPreviewView(null, "proj-1"), null);
  assert.equal(resolveSidebarHoverPreviewView({ kind: "sidebar-mode", mode: "inbox" }, null), "inbox");
  assert.equal(resolveSidebarHoverPreviewView({ kind: "sidebar-mode", mode: "threads" }, "proj-1"), "threads");
  assert.equal(resolveSidebarHoverPreviewView({ kind: "workspace-tool", projectId: "proj-1", tool: "terminals" }, "proj-1"), "terminals");
  assert.equal(resolveSidebarHoverPreviewView({ kind: "workspace-tool", projectId: "proj-1", tool: "terminals" }, "proj-2"), null);
  assert.equal(resolveSidebarHoverPreviewView({ kind: "workspace-tool", projectId: "proj-1", tool: "terminals" }, null), null);
});

test("isSameSidebarHoverPreview compares targets structurally", () => {
  const threadsA: SidebarHoverPreviewTarget = { kind: "sidebar-mode", mode: "threads" };
  const threadsB: SidebarHoverPreviewTarget = { kind: "sidebar-mode", mode: "threads" };
  const bots: SidebarHoverPreviewTarget = { kind: "sidebar-mode", mode: "bots" };
  const terminalsA: SidebarHoverPreviewTarget = { kind: "workspace-tool", projectId: "proj-1", tool: "terminals" };
  const terminalsB: SidebarHoverPreviewTarget = { kind: "workspace-tool", projectId: "proj-1", tool: "terminals" };
  const terminalsOtherProject: SidebarHoverPreviewTarget = { kind: "workspace-tool", projectId: "proj-2", tool: "terminals" };
  const files: SidebarHoverPreviewTarget = { kind: "workspace-tool", projectId: "proj-1", tool: "files" };

  assert.equal(isSameSidebarHoverPreview(null, null), true);
  assert.equal(isSameSidebarHoverPreview(threadsA, null), false);
  assert.equal(isSameSidebarHoverPreview(threadsA, threadsB), true);
  assert.equal(isSameSidebarHoverPreview(threadsA, bots), false);
  assert.equal(isSameSidebarHoverPreview(threadsA, terminalsA), false);
  assert.equal(isSameSidebarHoverPreview(terminalsA, terminalsB), true);
  assert.equal(isSameSidebarHoverPreview(terminalsA, terminalsOtherProject), false);
  assert.equal(isSameSidebarHoverPreview(terminalsA, files), false);
});

test("isHoverPreviewMatchingActiveView detects when a preview target is already the active sidebar view", () => {
  assert.equal(isHoverPreviewMatchingActiveView({ kind: "sidebar-mode", mode: "threads" }, "threads", "proj-1"), true);
  assert.equal(isHoverPreviewMatchingActiveView({ kind: "sidebar-mode", mode: "bots" }, "threads", "proj-1"), false);
  assert.equal(isHoverPreviewMatchingActiveView({ kind: "workspace-tool", projectId: "proj-1", tool: "terminals" }, "terminals", "proj-1"), true);
  assert.equal(isHoverPreviewMatchingActiveView({ kind: "workspace-tool", projectId: "proj-1", tool: "terminals" }, "threads", "proj-1"), false);
  assert.equal(isHoverPreviewMatchingActiveView({ kind: "workspace-tool", projectId: "proj-1", tool: "terminals" }, "terminals", "proj-2"), false);
});

test("sidebarRailHoverPreview defaults to true, persists false, and recovers invalid values", () => {
  assert.equal(parseSidebarPreferences(null).sidebarRailHoverPreview, true);
  assert.equal(parseSidebarPreferences(JSON.stringify({ pinnedWorkspaceIds: [], toolPins: {} })).sidebarRailHoverPreview, true);
  assert.equal(parseSidebarPreferences(JSON.stringify({ pinnedWorkspaceIds: [], toolPins: {}, sidebarRailHoverPreview: false })).sidebarRailHoverPreview, false);
  assert.equal(parseSidebarPreferences(JSON.stringify({ pinnedWorkspaceIds: [], toolPins: {}, sidebarRailHoverPreview: "nope" })).sidebarRailHoverPreview, true);
});

test("scrambleTextFrame preserves whitespace/length, decodes left-to-right on entry, and resolves to original text", () => {
  const label = "New terminal";
  const start = scrambleTextFrame(label, 0, "in", 0, 11);
  const mid = scrambleTextFrame(label, 0.55, "in", 2, 11);
  const end = scrambleTextFrame(label, 1, "in", 5, 11);

  assert.equal(start.length, label.length);
  assert.equal(start[3], " ");
  assert.notEqual(start, label);
  assert.equal(mid.length, label.length);
  assert.equal(mid[3], " ");
  assert.equal(mid.startsWith("New "), true);
  assert.equal(end, label);

  const exitStart = scrambleTextFrame(label, 0, "out", 0, 11);
  const exitEnd = scrambleTextFrame(label, 1, "out", 4, 11);
  assert.equal(exitStart, label);
  assert.equal(exitEnd.length, label.length);
  assert.equal(exitEnd[3], " ");
  assert.notEqual(exitEnd, label);
});
